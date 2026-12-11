import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ANGLE_PRESETS,
  LANDMARK_PRESETS,
  PARK_PRESETS,
  computeBuildingD1Passage,
  computeBuildingFocusPose,
  computeCameraPreset,
  computeParkPlacement,
  getBuildingDisplayName,
  getBuildingInfoList,
  parkPixelToWorld,
  parseCampusAssetsFromHtml,
  parseParkAssetsFromHtml,
} from './campusModel';

const SAMPLE_HTML_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/_____UEC_______________-________2__075e22d9.html',
);

const PARK_HTML_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/____________________________3__06832261.html',
);

test('parseCampusAssetsFromHtml extracts all 18 buildings and aerial textures from uploaded HTML', () => {
  const html = fs.readFileSync(SAMPLE_HTML_PATH, 'utf8');
  const assets = parseCampusAssetsFromHtml(html);

  assert.equal(assets.buildings.length, 18);
  assert.ok(assets.groundTextureUrl.startsWith('data:image/jpeg;base64,'));
  assert.ok(assets.aerialDetailTextureUrl.startsWith('data:image/jpeg;base64,'));

  for (const b of assets.buildings) {
    assert.equal(b.f.length, 4);
    assert.ok(b.h > 0);
    assert.ok(b.r.startsWith('data:image/jpeg;base64,'));
  }
});

test('parseParkAssetsFromHtml extracts Park aerial image and dimensions', () => {
  const html = fs.readFileSync(PARK_HTML_PATH, 'utf8');
  const park = parseParkAssetsFromHtml(html);

  assert.equal(park.width, 1332);
  assert.equal(park.height, 2576);
  assert.ok(park.groundTextureUrl.startsWith('data:image/jpeg;base64,'));
  assert.throws(() => parseParkAssetsFromHtml('<html></html>'), /تعذّر/);
});

test('computeParkPlacement stitches Park directly south of UEC with aligned landmarks', () => {
  const placement = computeParkPlacement(1332, 2576);

  assert.ok(placement.scale > 0.28 && placement.scale < 0.35);
  assert.ok(placement.minZ >= 550 && placement.minZ <= 560);
  assert.ok(placement.maxZ > 1300);

  // Eastern tree belt of park (px=1315) should align closely with UEC east tree belt (x=+240)
  const eastTrees = parkPixelToWorld(1315, 640, placement);
  assert.ok(Math.abs(eastTrees.x - 240) < 6, `Expected eastTrees.x ~240, got ${eastTrees.x}`);

  // Left edge of padel courts (px=68) should sit directly south of Building 18 east edge (-135)
  const padelLeft = parkPixelToWorld(68, 65, placement);
  assert.ok(padelLeft.x > -150 && padelLeft.x < -125, `Unexpected padelLeft.x ${padelLeft.x}`);
  assert.ok(padelLeft.z > 570 && padelLeft.z < 585, `Unexpected padelLeft.z ${padelLeft.z}`);
});

test('getBuildingDisplayName matches exact campus building naming conventions', () => {
  const html = fs.readFileSync(SAMPLE_HTML_PATH, 'utf8');
  const { buildings } = parseCampusAssetsFromHtml(html);

  assert.equal(getBuildingDisplayName(buildings[0].n, 0), '1 - Building B');
  assert.equal(getBuildingDisplayName(buildings[1].n, 1), '2 - Building C');
  assert.equal(getBuildingDisplayName(buildings[2].n, 2), '3 - Building D1');
  assert.equal(getBuildingDisplayName(buildings[3].n, 3), '4 - Library');
  assert.equal(getBuildingDisplayName(buildings[4].n, 4), '5 - جراج مغطى');
  assert.equal(getBuildingDisplayName(buildings[11].n, 11), '12 - Building E');
  assert.equal(getBuildingDisplayName(buildings[15].n, 15), '16 - مبنى 16');
  assert.equal(getBuildingDisplayName(buildings[16].n, 16), '17 - مبنى 17');
});

test('computeBuildingD1Passage cuts a clear under-roof passage inside Building 3 bounds', () => {
  const html = fs.readFileSync(SAMPLE_HTML_PATH, 'utf8');
  const { buildings } = parseCampusAssetsFromHtml(html);
  const p = computeBuildingD1Passage(buildings[2]);

  assert.ok(p.passX0 > p.x0 && p.passX1 < p.x1);
  assert.equal(p.passageWidth, 32);
  assert.ok(p.clearHeight > 15 && p.clearHeight < p.facadeHeight);
  assert.ok(p.depth > 40);
});

test('computeCameraPreset returns valid finite camera poses for all UEC and Park presets', () => {
  const html = fs.readFileSync(SAMPLE_HTML_PATH, 'utf8');
  const { buildings } = parseCampusAssetsFromHtml(html);
  const allPresets = [...LANDMARK_PRESETS, ...PARK_PRESETS, ...ANGLE_PRESETS];

  for (const aspect of [1440 / 900, 390 / 844]) {
    for (const preset of allPresets) {
      const pose = computeCameraPreset(preset.id, buildings, aspect);
      for (const v of [
        pose.position.x,
        pose.position.y,
        pose.position.z,
        pose.target.x,
        pose.target.y,
        pose.target.z,
      ]) {
        assert.ok(Number.isFinite(v), `Non-finite value in preset ${preset.id}`);
      }
      assert.ok(pose.position.y > 0, `Camera height should stay above ground for ${preset.id}`);
    }
  }
});

test('computeBuildingFocusPose computes valid focus poses for every campus building', () => {
  const html = fs.readFileSync(SAMPLE_HTML_PATH, 'utf8');
  const { buildings } = parseCampusAssetsFromHtml(html);
  const infos = getBuildingInfoList(buildings);

  assert.equal(infos.length, 18);
  for (const info of infos) {
    const pose = computeBuildingFocusPose(info, buildings, 1.6);
    assert.ok(Number.isFinite(pose.position.x));
    assert.ok(Number.isFinite(pose.position.y));
    assert.ok(Number.isFinite(pose.position.z));
    assert.ok(pose.position.y > 10);
  }
});

test('parseCampusAssetsFromHtml throws descriptive error on invalid input', () => {
  assert.throws(() => parseCampusAssetsFromHtml('<html></html>'), /تعذّر/);
});
