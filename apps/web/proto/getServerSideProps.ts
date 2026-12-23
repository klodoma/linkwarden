import { GetServerSideProps } from "next";
import { serverSideTranslations } from "next-i18next/serverSideTranslations";

// Every page's server-side props without the account lookup: the texts only
const getServerSideProps: GetServerSideProps = async ({ locale }) => ({
  props: await serverSideTranslations(locale ?? "en", ["common"]),
});

export default getServerSideProps;
