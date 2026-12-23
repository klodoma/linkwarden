import { NOT_IN_PROTOTYPE } from "./server";

// Stands in for the database client: any use of it is an error
export const prisma = new Proxy(
  {},
  {
    get() {
      throw new Error(`${NOT_IN_PROTOTYPE}: the database`);
    },
  }
);
