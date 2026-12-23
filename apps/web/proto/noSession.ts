// Stands in for the server's session lookup, which reads the database. The
// browser's session is a fixture (see server.ts).
export default async function getTokenFromRequest() {
  return null;
}
