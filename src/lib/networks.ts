/** Networks a payment can arrive on. Test networks only. */
export type Network = "Stellar" | "Solana" | "Base" | "Arbitrum" | "Ethereum" | "Polygon" | "Avalanche";
export type Remote = Exclude<Network, "Stellar">;
export const EVM: Remote[] = ["Base", "Arbitrum", "Ethereum", "Polygon", "Avalanche"];

export const SOLANA_USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

/** Circle CCTP domains, the USDC contract on each test network, and a public explorer. */
export const REMOTE: Record<
  Remote,
  { domain: number; label: string; usdc: string; rpc: string; tx: (h: string) => string }
> = {
  Solana: {
    domain: 5,
    label: "Solana Devnet",
    usdc: SOLANA_USDC_MINT,
    rpc: "https://api.devnet.solana.com",
    tx: (h) => `https://explorer.solana.com/tx/${h}?cluster=devnet`,
  },
  Base: {
    domain: 6,
    label: "Base Sepolia",
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    rpc: "https://sepolia.base.org",
    tx: (h) => `https://sepolia.basescan.org/tx/${h}`,
  },
  Arbitrum: {
    domain: 3,
    label: "Arbitrum Sepolia",
    usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    rpc: "https://sepolia-rollup.arbitrum.io/rpc",
    tx: (h) => `https://sepolia.arbiscan.io/tx/${h}`,
  },
  Ethereum: {
    domain: 0,
    label: "Ethereum Sepolia",
    usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    rpc: "https://ethereum-sepolia-rpc.publicnode.com",
    tx: (h) => `https://sepolia.etherscan.io/tx/${h}`,
  },
  Polygon: {
    domain: 7,
    label: "Polygon Amoy",
    usdc: "0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582",
    rpc: "https://polygon-amoy-bor-rpc.publicnode.com",
    tx: (h) => `https://amoy.polygonscan.com/tx/${h}`,
  },
  Avalanche: {
    domain: 1,
    label: "Avalanche Fuji",
    usdc: "0x5425890298aed601595a70AB815c96711a31Bc65",
    rpc: "https://api.avax-test.network/ext/bc/C/rpc",
    tx: (h) => `https://testnet.snowtrace.io/tx/${h}`,
  },
};
export const byDomain = (d: number) => (Object.keys(REMOTE) as Remote[]).find((k) => REMOTE[k].domain === d);
export const isRemote = (n: string): n is Remote => n in REMOTE;
