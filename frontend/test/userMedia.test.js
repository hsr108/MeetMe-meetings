import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { openUserMedia } from "../src/features/meeting/media/mediaStreams.js";

globalThis.MediaStream = class {
  constructor(tracks) {
    this.tracks = tracks;
  }
  getTracks() {
    return this.tracks;
  }
};

const fakeDevices = (getUserMedia) =>
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { mediaDevices: { getUserMedia } },
  });

const open = async (constraints) => new MediaStream(Object.keys(constraints));
const busy = Object.assign(new Error("busy"), { name: "NotReadableError" });

afterEach(() => delete globalThis.navigator);

test("opens camera and mic together", async () => {
  fakeDevices(open);
  const { stream, errors } = await openUserMedia({ video: true, audio: true });
  assert.deepEqual(stream.getTracks(), ["video", "audio"]);
  assert.deepEqual(errors, {});
});

test("a broken camera does not cost the mic, and is reported", async () => {
  fakeDevices(async (constraints) => {
    if (constraints.video) throw busy;
    return open(constraints);
  });
  const { stream, errors } = await openUserMedia({ video: true, audio: true });
  assert.deepEqual(stream.getTracks(), ["audio"]);
  assert.deepEqual(errors, { video: busy });
});

test("nothing opens: no stream and an error per device", async () => {
  fakeDevices(async () => {
    throw busy;
  });
  assert.deepEqual(await openUserMedia({ audio: true }), { stream: null, errors: { audio: busy } });
});
