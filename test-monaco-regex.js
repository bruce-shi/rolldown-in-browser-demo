const line = "import { Home } from './routes/Home';";
const stringRegex = /['"]([^'"]+)['"]/g;
let m;
while ((m = stringRegex.exec(line)) !== null) {
  console.log("Found:", m[1], "at", m.index, "to", m.index + m[0].length);
}
