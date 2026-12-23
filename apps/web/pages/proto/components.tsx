import getServerSideProps from "@/lib/client/getServerSideProps";
import Catalogue from "@/proto/Catalogue";

// Only in a build with PROTOTYPE=true; any other answers 404 (see
// proto/nextConfig.js)
export default Catalogue;

export { getServerSideProps };
