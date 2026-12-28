// Turns the web app into its own prototype when it is built with
// PROTOTYPE=true, and keeps the prototype out of every other build.
//
// The prototype is a separate server: the real pages and components, with every
// API route, the database client and the session lookup replaced. It has nothing
// to read real data with, whatever its environment holds.
const path = require("path");

const proto = (file) => path.join(__dirname, file);

module.exports = (nextConfig) => {
  const enabled = process.env.PROTOTYPE === "true";

  return {
    ...nextConfig,
    ...(enabled && {
      // A folder of its own, to run beside another build of the same checkout
      distDir: process.env.PROTO_DIST_DIR || ".next",
      redirects: async () => [
        { source: "/", destination: "/dashboard", permanent: false },
        { source: "/proto", destination: "/dashboard", permanent: false },
        {
          source: "/proto/:page((?!components$)[^/]+)/:rest*",
          destination: "/:page/:rest*",
          permanent: false,
        },
      ],
    }),
    webpack(config, context) {
      const { NormalModuleReplacementPlugin: Replace } = context.webpack;
      const result = nextConfig.webpack(config, context);

      if (!enabled) {
        // Next serves every file under pages/, so /proto becomes a 404 page
        result.plugins.push(
          new Replace(/[\\/]pages[\\/]proto[\\/]/, proto("NotFound.tsx"))
        );
        return result;
      }

      result.plugins.push(
        // Not logins, which the sign-in page also imports and which only reads
        // the environment
        new Replace(
          /[\\/]apps[\\/]web[\\/]pages[\\/]api[\\/](?!v1[\\/]logins[\\/])/,
          proto("apiStub.ts")
        ),
        new Replace(/^@linkwarden\/prisma$/, proto("noDatabase.ts")),
        new Replace(
          /^@\/lib\/api\/getTokenFromRequest$/,
          proto("noSession.ts")
        ),
        new Replace(
          /^@\/lib\/client\/getServerSideProps$/,
          proto("getServerSideProps.ts")
        ),
        // Shell renders the real AuthRedirect, so that one import stays
        new Replace(/^@\/layouts\/AuthRedirect$/, (resource) => {
          if (!resource.contextInfo.issuer.startsWith(__dirname + path.sep))
            resource.request = proto("Shell.tsx");
        })
      );

      return result;
    },
  };
};
