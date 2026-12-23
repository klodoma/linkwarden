// Stands in for the pages under pages/proto/ in a normal build
export default function NotFound() {
  return null;
}

export const getServerSideProps = async () => ({ notFound: true });
