import { readFileSync } from "node:fs";

const version = readFileSync(new URL("../VERSION", import.meta.url), "utf8").trim();

export default {
  name: "MOGE",
  slug: "moge",
  identifier: "com.iamartinlong.moge",
  version,
  copyright: "© 2027 iamartinlong",
  license: "MIT",
  out: "build",
  windows: {
    displayName: "墨格 MOGE",
    installDirName: "MOGE",
  },
  linux: {
    maintainer: "iamartinlong",
    comment: "墨格 MOGE 微信文章编辑与排版工作台",
    categories: ["Office", "Graphics"],
  },
};
