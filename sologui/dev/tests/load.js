// Loads the browser modules into Node (they only need window.SoLo).
const path = require("path");
globalThis.window = globalThis;
const dir = path.resolve(__dirname, "../../js");
module.exports = function load(...names) {
  for (const n of names) require(path.join(dir, n + ".js"));
  return globalThis.SoLo;
};
