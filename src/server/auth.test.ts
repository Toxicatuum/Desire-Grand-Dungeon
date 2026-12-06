import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  getConfiguredMasterPasscode,
  hashPassword,
  verifyMasterPasscode,
  verifyPassword,
} from './auth';
import { resolveDataDir } from './db';

test('Master passcode helper validates DGD_MASTER_PASSCODE and GD_MASTER_PASSCODE safely', () => {
  const prevDgd = process.env.DGD_MASTER_PASSCODE;
  const prevGd = process.env.GD_MASTER_PASSCODE;

  try {
    delete process.env.DGD_MASTER_PASSCODE;
    delete process.env.GD_MASTER_PASSCODE;
    assert.equal(getConfiguredMasterPasscode(), '');
    assert.equal(verifyMasterPasscode(''), true);

    process.env.GD_MASTER_PASSCODE = '  Geats-Secret-2026  ';
    assert.equal(getConfiguredMasterPasscode(), 'Geats-Secret-2026');
    assert.equal(verifyMasterPasscode('Geats-Secret-2026'), true);
    assert.equal(verifyMasterPasscode('  Geats-Secret-2026 '), true);
    assert.equal(verifyMasterPasscode('wrong-pass'), false);
    assert.equal(verifyMasterPasscode(undefined), false);

    process.env.DGD_MASTER_PASSCODE = 'DgpPrimary99';
    assert.equal(getConfiguredMasterPasscode(), 'DgpPrimary99');
    assert.equal(verifyMasterPasscode('DgpPrimary99'), true);
    assert.equal(verifyMasterPasscode('Geats-Secret-2026'), false);
  } finally {
    if (prevDgd === undefined) delete process.env.DGD_MASTER_PASSCODE;
    else process.env.DGD_MASTER_PASSCODE = prevDgd;
    if (prevGd === undefined) delete process.env.GD_MASTER_PASSCODE;
    else process.env.GD_MASTER_PASSCODE = prevGd;
  }
});

test('Password hashing and verification use salted scrypt hashes', () => {
  const hash = hashPassword('DesireDriver9!');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('DesireDriver9!', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('SQLite data directory resolution prioritizes DGD_DATA_DIR, RAILWAY_VOLUME_MOUNT_PATH, /app/data, then local ./data', () => {
  assert.equal(
    resolveDataDir({ DGD_DATA_DIR: '/custom/vol', RAILWAY_VOLUME_MOUNT_PATH: '/app/data' }, () => true),
    path.resolve('/custom/vol'),
  );
  assert.equal(
    resolveDataDir({ RAILWAY_VOLUME_MOUNT_PATH: '/app/data' }, () => false),
    path.resolve('/app/data'),
  );
  assert.equal(
    resolveDataDir({}, (p) => p === '/app/data'),
    '/app/data',
  );
  assert.equal(
    resolveDataDir({}, () => false),
    path.resolve(process.cwd(), 'data'),
  );
});

import { isSafeUploadFilename, isValidImageSrc } from './auth';

test('Upload filename & image source validation allows /uploads/ files and rejects path traversal', () => {
  assert.equal(isSafeUploadFilename('buckle_123-abc.png'), true);
  assert.equal(isSafeUploadFilename('id-core.webp'), true);
  assert.equal(isSafeUploadFilename('../secret.png'), false);
  assert.equal(isSafeUploadFilename('shell.sh'), false);
  assert.equal(isSafeUploadFilename('a/b.png'), false);

  assert.equal(isValidImageSrc('/uploads/buckle_123.png'), true);
  assert.equal(isValidImageSrc('/assets/aistudio/image_057add12.png'), true);
  assert.equal(isValidImageSrc('/uploads/../etc/passwd'), false);
  assert.equal(isValidImageSrc('javascript:alert(1)'), false);
});

