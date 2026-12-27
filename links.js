/* The only place the app builds FOMO URLs. Never drop a parameter, never shorten or wrap a link. */
(function (root) {
  const CHAIN_ID = { solana: 1399811149, robinhood: 4663, base: 8453, bnb: 56 };
  const SIGNUP_URL = "https://fomo.family/r/savipww";
  const CHAIN_ALIAS = { pumpfun: "solana", pumpswap: "solana", pump: "solana" };

  function chainKey(chain) {
    const c = (chain || "solana").toLowerCase();
    return CHAIN_ALIAS[c] || c;
  }

  function coinUrl(address, chain) {
    const key = chainKey(chain);
    if (!(key in CHAIN_ID)) return SIGNUP_URL;
    return (
      "https://fomo.family/coin?address=" +
      address +
      "&chainId=" +
      CHAIN_ID[key] +
      "&r=savipww&source=share_link"
    );
  }

  function profileUrl(handle) {
    const h = String(handle || "").replace(/^@+/, "");
    if (!h) return SIGNUP_URL;
    return "https://fomo.family/profile/" + h + "?source=share_link&r=savipww";
  }

  root.DeskLinks = {
    CHAIN_ID: CHAIN_ID,
    SIGNUP_URL: SIGNUP_URL,
    coinUrl: coinUrl,
    profileUrl: profileUrl,
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = (typeof globalThis !== "undefined" ? globalThis : this).DeskLinks;
}
