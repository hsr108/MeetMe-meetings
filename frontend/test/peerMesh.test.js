import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createPeerMesh } from "../src/features/meeting/webrtc/peerMesh.js";

// Minimal WebRTC fakes: enough surface for peerMesh/peerConnection.
class FakePeerConnection {
  static instances = [];
  constructor() {
    this.senders = [];
    this.closed = false;
    this.offers = 0;
    FakePeerConnection.instances.push(this);
  }
  getSenders() { return this.senders; }
  removeTrack(sender) { this.senders = this.senders.filter((s) => s !== sender); }
  addTrack(track) {
    const sender = { track, async replaceTrack(next) { this.track = next; } };
    this.senders.push(sender);
  }
  async createOffer() { this.offers += 1; return { type: "offer", sdp: "o" }; }
  async createAnswer() { return { type: "answer", sdp: "a" }; }
  async setLocalDescription(d) { this.localDescription = d; }
  async setRemoteDescription(d) { this.remoteDescription = d; }
  async addIceCandidate(c) { this.candidate = c; }
  close() { this.closed = true; }
}

const fakeStream = (...kinds) => {
  const tracks = kinds.map((kind) => ({ kind, stopped: false, stop() { this.stopped = true; } }));
  return { tracks, getTracks: () => tracks };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const sentTracks = (pc) => pc.senders.map((sender) => sender.track);

let signals;
let mesh;
let placeholder;

beforeEach(() => {
  globalThis.RTCPeerConnection = FakePeerConnection;
  globalThis.RTCSessionDescription = function (d) { return d; };
  globalThis.RTCIceCandidate = function (c) { return c; };
  FakePeerConnection.instances = [];
  signals = [];
  placeholder = fakeStream("audio", "video");
  mesh = createPeerMesh({
    sendSignal: (to, payload) => signals.push([to, payload]),
    onRemoteStream: () => {},
    createPlaceholder: () => placeholder,
  });
});

test("addPeers skips self and existing peers", () => {
  mesh.addPeers(["me", "a"], "me");
  mesh.addPeers(["me", "a", "b"], "me");
  assert.equal(FakePeerConnection.instances.length, 2);
});

test("offerTo sends one offer to each listed peer", async () => {
  mesh.addPeers(["a", "b", "later"], "me");
  mesh.offerTo(["me", "a", "b"]);
  await flush();
  assert.deepEqual(signals.map(([to]) => to).sort(), ["a", "b"]);
  assert.ok(signals.every(([, payload]) => payload.sdp.type === "offer"));
});

test("setLocalStream swaps tracks without a new offer and stops the previous stream", async () => {
  const camera = fakeStream("audio", "video");
  const screen = fakeStream("audio", "video");
  mesh.setLocalStream(camera);
  mesh.addPeers(["a"], "me");
  const [pc] = FakePeerConnection.instances;
  assert.deepEqual(sentTracks(pc), camera.tracks);

  mesh.setLocalStream(screen);
  await flush();
  assert.deepEqual(sentTracks(pc), screen.tracks);
  assert.ok(camera.tracks.every((track) => track.stopped));
  assert.equal(pc.offers, 0);
});

test("a missing camera or mic is filled by the placeholder, which stays usable", async () => {
  const micOnly = fakeStream("audio");
  mesh.addPeers(["a"], "me");
  const [pc] = FakePeerConnection.instances;
  assert.deepEqual(sentTracks(pc), placeholder.tracks);

  mesh.setLocalStream(micOnly);
  await flush();
  assert.deepEqual(sentTracks(pc), [micOnly.tracks[0], placeholder.tracks[1]]);

  mesh.setLocalStream(null);
  await flush();
  assert.deepEqual(sentTracks(pc), placeholder.tracks);
  assert.ok(placeholder.tracks.every((track) => !track.stopped));
});

test("an incoming offer is answered", async () => {
  mesh.addPeers(["a"], "me");
  mesh.handleSignal("a", JSON.stringify({ sdp: { type: "offer", sdp: "x" } }));
  await flush();
  assert.deepEqual(signals, [["a", { sdp: { type: "answer", sdp: "a" } }]]);
});

test("unknown peers and malformed signals are ignored", () => {
  mesh.handleSignal("ghost", JSON.stringify({ ice: {} }));
  mesh.addPeers(["a"], "me");
  mesh.handleSignal("a", "{not json");
  assert.equal(signals.length, 0);
});

test("removePeer and closeAll close connections", () => {
  mesh.addPeers(["a", "b"], "me");
  mesh.removePeer("a");
  assert.equal(FakePeerConnection.instances[0].closed, true);
  mesh.closeAll();
  assert.equal(FakePeerConnection.instances[1].closed, true);
  mesh.addPeers(["a"], "me");
  assert.equal(FakePeerConnection.instances.length, 3);
});

test("a broken connection is repaired by the side that offered, until it is back", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  mesh.addPeers(["a", "b"], "me");
  mesh.offerTo(["a"]);
  const [a, b] = FakePeerConnection.instances;
  const setState = (pc, state) => {
    pc.connectionState = state;
    pc.onconnectionstatechange();
  };
  setState(a, "disconnected");
  setState(b, "disconnected");
  t.mock.timers.tick(4000);
  t.mock.timers.tick(4000);
  assert.equal(a.offers, 3); // the first offer and two repairs
  assert.equal(b.offers, 0);

  setState(a, "connected");
  t.mock.timers.tick(20_000);
  assert.equal(a.offers, 3);

  setState(a, "failed");
  mesh.removePeer("a");
  t.mock.timers.tick(20_000);
  assert.equal(a.offers, 3);
});
