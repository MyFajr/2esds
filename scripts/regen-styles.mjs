
import { writeFileSync } from "node:fs";
import { buildUiStylesheet } from "../src/features/shared-ui/stylesheet.ts";
const css = `/* 2ESDS plugin-owned UI shell — generated from UI tokens */
${buildUiStylesheet()}


/* Temporary file controls used by the Stage 7 host file bridge. */
.esds-hidden-file-input {
\tdisplay: none !important;
}
`;
writeFileSync("styles.css", css);
console.log("styles.css regenerated", css.length, "bytes");
