import { defineConfig,globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([".next/**","next-env.d.ts","playwright-report/**","test-results/**"]),
  { files:["app/api/**/*.ts"], rules:{"react-hooks/purity":"off"} },
  {rules:{
    "react-hooks/set-state-in-effect":"off",
    "react-hooks/exhaustive-deps":"warn",
    "@next/next/no-img-element":"off",
  }},
]);
