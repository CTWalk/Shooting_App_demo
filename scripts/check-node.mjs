const version = process.versions.node.split(".").map(Number);
const [major, minor] = version;

const supported =
  (major === 20 && minor >= 19) ||
  (major === 22 && minor >= 12) ||
  major >= 24;

if (!supported) {
  console.error(`Angular 21 requires Node ^20.19.0 || ^22.12.0 || ^24.0.0. Current Node is ${process.versions.node}.`);
  process.exit(1);
}

console.log(`Node ${process.versions.node} is compatible with Angular 21.`);
