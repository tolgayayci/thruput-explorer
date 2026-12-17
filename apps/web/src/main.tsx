import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router";
import "@tx/kontur/tokens.css";
import "@tx/kontur/components.css";
import "./styles/app.css";
import { AppProvider } from "./lib/state";
import { Home } from "./pages/Home";
import { Blocks } from "./pages/Blocks";
import { Block } from "./pages/Block";
import { Txs } from "./pages/Txs";
import { Tx } from "./pages/Tx";
import { Address } from "./pages/Address";
import { Contracts } from "./pages/Contracts";
import { SearchPage } from "./pages/SearchPage";
import { NotFound } from "./pages/NotFound";

declare global { interface Window { dataLayer?: unknown[] } }

/** Scroll to the top on navigation, and tell GTM about the page view (this is a single-page app). */
let firstView = true;
function RouteEffects() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    // The first load is GTM's own page view; later ones are client-side navigations.
    if (firstView) { firstView = false; return; }
    const t = setTimeout(() => window.dataLayer?.push({ event: "page_view", page_path: pathname + search, page_location: window.location.href, page_title: document.title }), 50);
    return () => clearTimeout(t);
  }, [pathname, search]);
  return null;
}

/** Old links from the official explorer: same pages, other URLs. */
function BlockTxsRedirect() {
  const { height } = useParams();
  return <Navigate replace to={`/block/${height}#txs`} />;
}
function AddressRedirect() {
  const { addr } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={`/address/${addr}${search}${hash}`} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <RouteEffects />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/blocks" element={<Blocks />} />
          <Route path="/block/:height" element={<Block />} />
          <Route path="/block/:height/transactions" element={<BlockTxsRedirect />} />
          <Route path="/txs" element={<Txs />} />
          <Route path="/tx/:hash" element={<Tx />} />
          <Route path="/address/:addr" element={<Address />} />
          <Route path="/wallet/:addr" element={<AddressRedirect />} />
          <Route path="/contract/:addr" element={<AddressRedirect />} />
          <Route path="/contracts" element={<Contracts />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
