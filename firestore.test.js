const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_creator_123";
const BOB_UID = "bob_creator_456";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validProjectPayload(uid, overrides = {}) {
  const past = new Date(Date.now() - 2000);
  return {
    userId: uid,
    name: "Demo Promo Produk 3D",
    sourceBody: "function onFrame(ctx, w, h, t) { ctx.fillStyle='#000'; ctx.fillRect(0,0,w,h); }",
    aspect: "9:16",
    fps: 30,
    durationSeconds: 15,
    longEdge: 1080,
    runtimeMode: "auto",
    colorGradePreset: "none",
    bgmPreset: "none",
    ambiencePreset: "none",
    propsValues: { title: "Studio 12.5" },
    schemaVersion: 125,
    createdAt: past,
    updatedAt: past,
    ...overrides,
  };
}

function validProfilePayload(uid, overrides = {}) {
  const past = new Date(Date.now() - 2000);
  return {
    userId: uid,
    displayName: "Alice Creator",
    email: "alice@example.com",
    photoUrl: "https://example.com/avatar.png",
    createdAt: past,
    updatedAt: past,
    ...overrides,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

// --- 1. UNAUTHENTICATED DENIAL ---
test("Unauthenticated user cannot read or write profiles or projects", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).set(validProfilePayload(ALICE_UID))
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("projects").get()
  );
  await assertFails(
    unauthDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("projects")
      .doc("proj_1")
      .set(validProjectPayload(ALICE_UID))
  );
});

// --- 2. USER PROFILE PRIVACY & VALIDATION ---
test("Owner can create, read, and partially update private UserProfile; cross-user & ghost fields blocked", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  // Create valid profile (mirrors CloudSyncRepository.upsertUserProfile)
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set(validProfilePayload(ALICE_UID))
  );
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).get());

  // Partial update preserves createdAt and userId
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      displayName: "Alice Pro",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject PII read/write by another user
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).update({
      displayName: "Hijacked",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject listing root /users collection
  await assertFails(aliceDb.collection("users").get());

  // Reject shadow/ghost field injection (role escalation)
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .update({
        role: "admin",
        updatedAt: new Date(Date.now() - 1000),
      })
  );
});

// --- 3. PROJECT CRUD, PARTIAL UPDATES, IMMUTABILITY & KOTLIN PARITY ---
test("Owner can create, list, update, and delete CloudStudioProject with exact Kotlin payload", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const projectsCol = aliceDb.collection("users").doc(ALICE_UID).collection("projects");

  // Empty subcollection list succeeds (matches CloudSyncRepository.observeProjects)
  await assertSucceeds(projectsCol.orderBy("updatedAt", "desc").get());

  // Create valid project (no `@DocumentId` 'id' key)
  await assertSucceeds(
    projectsCol.doc("proj_abc_123").set(validProjectPayload(ALICE_UID))
  );

  // List non-empty subcollection
  await assertSucceeds(projectsCol.orderBy("updatedAt", "desc").get());
  await assertSucceeds(projectsCol.doc("proj_abc_123").get());

  // Partial update (matches CloudSyncRepository.saveProject existing-doc update)
  await assertSucceeds(
    projectsCol.doc("proj_abc_123").update({
      name: "Demo Promo Produk 3D (Revisi)",
      sourceBody: "function onFrame(ctx, w, h, t) { ctx.fillStyle='#111'; ctx.fillRect(0,0,w,h); }",
      aspect: "16:9",
      fps: 60,
      durationSeconds: 20,
      longEdge: 1920,
      runtimeMode: "studio",
      colorGradePreset: "cinema",
      bgmPreset: "lofi",
      ambiencePreset: "none",
      propsValues: { title: "Updated" },
      schemaVersion: 125,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject mutating immutable createdAt
  await assertFails(
    projectsCol.doc("proj_abc_123").update({
      createdAt: new Date(Date.now() - 500),
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject injecting `@DocumentId` 'id' field on fresh create
  await assertFails(
    projectsCol
      .doc("proj_extra_id")
      .set(validProjectPayload(ALICE_UID, { id: "proj_extra_id" }))
  );

  // Reject future tampered timestamp
  await assertFails(
    projectsCol
      .doc("proj_future_ts")
      .set(validProjectPayload(ALICE_UID, { createdAt: new Date(Date.now() + 60000) }))
  );

  // Reject invalid fps bounds
  await assertFails(
    projectsCol.doc("proj_bad_fps").set(validProjectPayload(ALICE_UID, { fps: 999 }))
  );

  // Reject ghost field on update
  await assertFails(
    projectsCol.doc("proj_abc_123").update({
      isVerified: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Owner can delete own project
  await assertSucceeds(projectsCol.doc("proj_abc_123").delete());
});

// --- 4. CROSS-USER ISOLATION & IDENTITY SPOOFING ---
test("Cross-user access and identity spoofing on projects are strictly denied", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await context
      .firestore()
      .collection("users")
      .doc(BOB_UID)
      .collection("projects")
      .doc("bob_proj_1")
      .set(validProjectPayload(BOB_UID));
  });

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobProjects = aliceDb.collection("users").doc(BOB_UID).collection("projects");

  await assertFails(bobProjects.get());
  await assertFails(bobProjects.doc("bob_proj_1").get());
  await assertFails(
    bobProjects.doc("bob_proj_1").update({
      name: "Hijacked",
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(bobProjects.doc("bob_proj_1").delete());

  // Alice cannot write a project under her own path with Bob's userId
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("projects")
      .doc("spoof_1")
      .set(validProjectPayload(BOB_UID))
  );
});
