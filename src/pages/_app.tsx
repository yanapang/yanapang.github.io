import '@/styles/globals.css';

import type { AppProps } from 'next/app';
import Head from 'next/head';
import { useRouter } from 'next/router';

const SITE_NAME = "Yana's Blog";

// 페이지가 직접 <title>을 넣으면(posts/[slug]) 그쪽이 우선한다
const PAGE_TITLES: Record<string, string> = {
  '/about': 'About',
  '/posts': 'Posts',
  '/digest': 'Tech Digest',
  '/digest/[date]': 'Tech Digest',
  '/contact': 'Contact',
};

export default function App({ Component, pageProps }: AppProps) {
  const pageTitle = PAGE_TITLES[useRouter().pathname];

  return (
    <>
      <Head>
        <title>{pageTitle ? `${pageTitle} | ${SITE_NAME}` : SITE_NAME}</title>
      </Head>
      <Component {...pageProps} />
    </>
  );
}
