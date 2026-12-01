const [host, pkg, signatures] = process.argv.slice(2);
if (!host || !pkg || !signatures) {
  console.error('usage: assetlinks-vouch.mjs <host> <package> <sha256 signatures, comma separated>');
  process.exit(2);
}

const url = `https://${host}/.well-known/assetlinks.json`;
const answer = await fetch(url, { redirect: 'manual' });
const type = answer.headers.get('content-type') ?? '';
if (answer.status !== 200 || !type.startsWith('application/json')) {
  console.error(`${url} answered ${answer.status} ${type}; Android verifies only a direct 200 application/json`);
  process.exit(1);
}
const wanted = signatures.split(/,\s*/).map((signature) => signature.toUpperCase());
const statements = await answer.json();
const vouched =
  Array.isArray(statements) &&
  statements.some(
    ({ relation, target }) =>
      relation?.includes('delegate_permission/common.handle_all_urls') &&
      target?.namespace === 'android_app' &&
      target.package_name === pkg &&
      wanted.every((signature) =>
        target.sha256_cert_fingerprints?.some((fingerprint) => fingerprint.toUpperCase() === signature),
      ),
  );
if (!vouched) {
  console.error(`${url} does not vouch for ${pkg} signed by ${signatures}`);
  process.exit(1);
}
console.log(`${url} vouches for ${pkg} signed by ${signatures}`);
