// Tokens
export const ARB = "0x912CE59144191C1204E64559FE8253a0e49E6548"
export const AURA = "0x1509706a6c66CA549ff0cB464de88231DDBe213B"
export const BAL = "0x040d1EdC9569d4Bab2D15287Dc5A4F10F56a56B8"
export const COW = "0xcb8b5CD20BdCaea9a010aC1F8d835824F5C87A04"
export const DAI = "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1"
export const COMP = "0x354A6dA3fcde098F8389cad84b0182725c6C91dE"
export const EUL = "0x462cD9E0247b2e63831c3189aE738E5E9a5a4b64"
export const EURe = "0x0c06cCF38114ddfc35e07427B9424adcca9F44F8" // Monerium EUR emoney
export const ezETH = "0x2416092f143378750bb29b79eD961ab195CcEea5"
export const FLUID = "0x61E030A56D33e8260FdD81f03B162A79Fe3449Cd"
export const GHO = "0x7dfF72693f6A4149b17e7C6314655f6A9F7c8B33"
export const GMX = "0xfc5A1A6EB076a2C7aD06eD22C90d7E710E35ad0a"
export const MORPHO = "0x40BD670A58238e6E230c430BBb5cE6ec0d40df48"
export const PENDLE = "0x0c880f6761F1af8d9Aa9C466984b80DAb9a8c9e8"
export const RPL = "0x35E5dB674D8e93a03d814FA0ADa70731efe8a4b9"
export const rsETH = "0x4186BFC76E2E237523CBC30FD220FE055156b41F"
export const sUSDai = "0x0B2b2B2076d95dda7817e785989fE353fe955ef9"
export const sUSDe = "0x211Cc4DD073734dA055fbF44a2b4667d5E5fE5d2"
export const sUSDC = "0x940098b108fB7D0a7E374f6eDED7760787464609"
export const sUSDS = "0xdDb46999F8891663a8F2828d25298f70416d7610"
export const syrupUSDC = "0x41CA7586cC1311807B4605fBB748a3B8862b42b5"
export const thBILL = "0xfDD22Ce6D1F66bc0Ec89b20BF16CcB6670F55A5a"
export const USDai = "0x0A1a1A107E45b7Ced86833863f482BC5f4ed82EF"
export const USDe = "0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34"
export const USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831"
export const USDCe = "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8"
export const USDG = "0x004B506865409877C9fA29bfb1ebA929984B9bbC"
export const USDS = "0x6491c05A82219b8D1479057361ff1654749b876b"
export const USDT = "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9"
export const weETH = "0x35751007a407ca6FEFfE80b3cB397736D2cf4dbe"
export const WETH = "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1"
export const wstETH = "0x5979D7b546E38E414F7E9822514be443A4800529"

export const aura = {
  auraAaveGhoUsdtUsdcRewarder: "0x627305fF273640e0468D3c5DFE4FC2Adb1D013e8",
} as const

export const balancerV2 = {
  // pIds
  b4PoolPid:
    "0x423a1323c871abc9d89eb06855bf5347048fc4a5000000000000000000000496",
} as const

export const balancerV3 = {
  // BPTs
  aaveGhoUsdtUsdc: "0x19B001e6Bc2d89154c18e2216eec5C8c6047b6d8",

  // Gauges
  aaveGhoUsdtUsdcGauge: "0x915475b32983b7EB1235c1b6752149b454f81ad8",
} as const

export const compoundV3 = {
  cUsdcV3: "0x9c4ec768c28520B50860ea7a15bd7213a9fF58bf",
  cUsdtV3: "0xd98Be00b5D27fc98112BdE293e487f8D4cA57d07",
  cUsdceV3: "0xA5EDBDD9646f8dFF606d7448e414884C7d905dCA",
} as const

export const euler = {
  esUsdc: "0xa7a9B773f139010f284E825a74060648d91dE37a",
  esUsds: "0x0EE8D628411F446BFbbe08BDeF53E42414C8fBC4",
  eUsdc: "0x0a1eCC5Fe8C9be3C809844fcBe615B46A869b899",
  eUsdt: "0x37512f45b4ba8808910632323b73783ca938cd51",
} as const

export const fluid = {
  // fToken
  fGho: "0x037dFf1C12805707d7c29F163E0F09fC9102657A",
  fsUsds: "0x3459fcc94390C3372c0F7B4cD3F8795F0E5aFE96",
  fUsdc: "0x1A996cb54bb95462040408C06122D45D6Cdb6096",
  fUsdt: "0x4A03F37e7d3fC243e3f99341d36f4b829BEe5E03",

  // Rewards
  fluidRewardsJul2025: "0x94312a608246Cecfce6811Db84B3Ef4B2619054E", // $FLUID MerkleDistributor (Fluid Rewards - July 2025)
  fGhoRewardsJul2025: "0xF36029358A684CdDD5103A4b84dC8a832c6e5b40", // GHO Arbitrum/Base $FLUID MerkleDistributor (Fluid Rewards GHO - July 2025)
} as const

export const gmx = {
  router: "0x7452c558d45f8afC8c83dAe62C3f8A5BE19c71f6", // Users will approve this router for token spenditures
  uiFeeReceiver: "0xff00000000000000000000000000000000000001",
  marketToken: "0x70d95587d40A2caf56bd97485aB3Eec10Bee6336",
  orderVault: "0x31eF83a530Fde1B38EE9A18093A333D8Bbbc40D5",
  exchangeRouters: [
    "0x5aC4e27341e4cCcb3e5FD62f9E62db2Adf43dd57",
    "0x602b805EedddBbD9ddff44A7dcBD46cb07849685",
  ],
} as const

export const morpho = {
  // Vaults
  gauntletUsdgPremium: "0x390c1bb01F3F627144a40617e287d4cE3D5aBCfa", // Gauntlet USDG Premium (Vault V2)
  kpkEureYieldV2: "0x7bfdE3A7bd346Da92521D384563F89BB45dE1f60", // kpk EURe Yield v2
  kpkUsdcYieldV1: "0x2C609d9CfC9dda2dB5C128B2a665D921ec53579d", // kpk USDC Yield v1
  kpkUsdcYieldV2: "0x5837e4189819637853a357aF36650902347F5e73", // kpk USDC Yield v2
  steakhouseUsdgPro: "0xbeeFf72B77e7584a450E887125F25E8D8819016a", // Steakhouse USDG Pro (Vault V2)

  // Oracles
  oracleSusdsUsdc: "0x52CC7c3b27bb61D0a83785B5344acC919F8f7124",
  oraclesyrupUsdcUsdc: "0x8f30fF3d54e69D4dfD5E99a9937474FaDdf27009",
  oracleUsdcRpl: "0x2d8380D2E2DBE516049fA2c4CB2EC48C418d249C",
  adaptativeCurveIrm: "0x66F30587FB8D4206918deb78ecA7d5eBbafD06DA",
} as const

export const pendle = {
  // Markets
  marketSyrupUsdc29Jan2026: "0xAE4116499F20f27F82524363c5d5529fA24Fdf10",
  marketUsDai19Feb2026: "0x3308574370f19eA639f4671838e01Cfb77d8db70",
  marketsUsDai19Feb2026: "0x2092Fa5d02276B3136A50F3C2C3a6Ed45413183E",

  // PTs
  ptSyrupUsdc29Jan2026: "0x1Ef58a7aF39883CC95c59a2c106b726C64c2ECC6",
  ptUsDai19Feb2026: "0x5B2C615E22272234AACF187632a0531cA1243279",
  ptsUsDai19Feb2026: "0x1BF1311FCF914A69Dd5805C9B06b72F80539cB3f",
} as const

export const uniswapV2 = {
  wethCow: "0x10Cab08D1490a56bDa21A191C20771fcB5453F54",
} as const

export const cowSwap = {
  gpv2VaultRelayer: "0xC92E8bdf79f0507f65a392b0ab4667716BFE0110",
} as const
