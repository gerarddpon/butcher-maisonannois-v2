const { chromium } = require("playwright-core");

async function launch(options = {}) {
  return chromium.launch({
    args: ["--no-sandbox"],
    ...options,
  });
}

module.exports = { launch };
