// Reads public reference data as literals; never executes downloaded code.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const ts = require("typescript");
const input = process.argv[2] || "/tmp";
const output = path.join(__dirname, "../content/sources");
const stamp =
  process.env.CUBEIO_SOURCE_DATE || new Date().toISOString().slice(0, 10);
function literal(node) {
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  throw new Error("Expected a data literal: " + node.getText().slice(0, 80));
}
function variable(source, name) {
  let found;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText() === name)
      found = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (!found) throw new Error("Missing " + name);
  return found;
}
const jperm = [],
  documents = [];
for (const type of ["OLL", "PLL"]) {
  const lower = type.toLowerCase();
  const js = fs.readFileSync(
    path.join(input, `cubingio-jperm-${lower}.js`),
    "utf8",
  );
  const source = ts.createSourceFile(
    lower + ".js",
    js,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const scrambles = literal(variable(source, "algsetScrambles"));
  const cases = variable(source, "algsetAlgs").elements.map((object, index) => {
    const props = Object.fromEntries(
      object.properties
        .filter((p) => ["name", "group"].includes(p.name?.getText()))
        .map((p) => [p.name.getText(), literal(p.initializer)]),
    );
    return {
      type,
      name: String(props.name),
      group: props.group,
      scrambles: scrambles[index],
      sourceIndex: index,
    };
  });
  if (
    cases.length !== (type === "OLL" ? 57 : 21) ||
    scrambles.length !== cases.length
  )
    throw new Error("Incomplete J Perm source");
  jperm.push(...cases);
  documents.push({
    source: "jperm",
    type,
    url: `https://jperm.net/lib/${lower}.js?v=20190924-1156`,
    retrieved: stamp,
    sha256: crypto.createHash("sha256").update(js).digest("hex"),
  });
}
fs.writeFileSync(
  path.join(output, "jperm.json"),
  JSON.stringify({ retrieved: stamp, cases: jperm }, null, 2) + "\n",
);
fs.writeFileSync(
  path.join(output, "manifest.json"),
  JSON.stringify(documents, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    jpermCases: jperm.length,
    trainerScrambles: jperm.reduce((n, c) => n + c.scrambles.length, 0),
  }),
);
