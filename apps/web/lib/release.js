// What this build is, for the foot of the side menu (components/ReleaseInfo.tsx).
//
// next.config.js reads it once, while it builds, from VERSION_JSON: the text of the
// VERSION.json a release writes. Nothing is guessed. A field that is missing or does
// not read as what it should be is left out, and without a commit there is no version.
const text = (value, pattern) =>
  typeof value === "string" && pattern.test(value) ? value : undefined;

// A release names the two main environments in short
const NAMES = { dev: "development", prod: "production" };

const parse = (json) => {
  try {
    return JSON.parse(json) || {};
  } catch {
    return {};
  }
};

/** @param {Record<string, string | undefined>} env */
module.exports = (env = process.env) => {
  const given = parse(env.VERSION_JSON);
  const environment = text(given.environment, /^[\w.-]{1,60}$/);
  const commit = text(given.commit, /^[0-9a-f]{40}$/);
  const deployedAt = text(given.deployed_at, /^\d{4}-\d{2}-\d{2}T/);

  return {
    // The prototype is one whatever it was given
    environment:
      env.PROTOTYPE === "true"
        ? "prototype"
        : NAMES[environment] ?? environment,
    ...(commit && {
      commit,
      commit_short: commit.slice(0, 7),
      branch: text(given.branch, /^\S{1,200}$/),
      tag: text(given.tag, /^v\d+\.\d+\.\d+$/),
      version: text(given.version, /^\d{4}\.\d{2}\.\d{2}\.\d{1,3}$/),
      deployed_at: Number.isNaN(Date.parse(deployedAt))
        ? undefined
        : deployedAt,
      dirty: given.dirty === true || undefined,
    }),
  };
};
