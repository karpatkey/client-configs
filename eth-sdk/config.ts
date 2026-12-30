import { defineConfig } from "@gnosis-guild/eth-sdk"
import { contracts as deFiKitContracts } from "defi-kit"

export const contracts = {
  mainnet: {
    ...deFiKitContracts.mainnet,
    aaveV3: {
      ...deFiKitContracts.mainnet.aaveV3,
      poolHorizonV3: "0xAe05Cd22df81871bc7cC2a04BeCfb516bFe332C8", // Aave v3 Horizon (RWA market) Pool
      aaveCollectorV2: "0x464C71f6c2F760DdA6093dCB91C24c39e5d6e18c",
      umbrellaBatchHelper: "0xCe6Ced23118EDEb23054E06118a702797b13fc2F",
      stkwaEthToken: "0xaAFD07D53A7365D3e9fb6F3a3B09EC19676B73Ce", // stkwaEthWETH
      umbrellaRewardsController: "0x4655Ce3D625a63d30bA704087E52B4C31E38188B",
      stataTokenV2: "0x487c2C53c0866F0A73ae317bD1A28F63ADcD9aD1", // StataTokenV2 implementation — ERC-4626 wrapper for aTokens
      sGho: "0xE1753F2e00940cC31213dd92013cF019DFE4ca1d", // Savings GHO (sGHO) — ERC-4626 vault
    },
    aaveV4: {
      // Bluechip Spoke - WBTC/WETH/cbBTC/wstETH collateral (Prime Hub), stablecoin
      // credit lines to Prime and Core Hubs
      bluechipSpoke: "0x973a023A77420ba610f06b3858aD991Df6d85A08",
      // Gold Spoke - XAUt collateral (reserve 0), USDC / USDT and other stablecoin credit
      // lines on the Core Hub. Same Spoke ABI as the Bluechip Spoke (implementation
      // 0x70ed94A65dF287dc54184963D7a9EDc83DD34223, verified).
      goldSpoke: "0x65407b940966954b23dfA3caA5C0702bB42984DC",
      // Main Spoke - USDC supply to the Core Hub (reserve 7), among others. Same function set
      // as the Bluechip Spoke (implementation 0xABd0E26FE17BDe4F1f1187Ed8aA80C274E03D8b5).
      mainSpoke: "0x94e7A5dCbE816e498b89aB752661904E2F56c485",
      // Maple SyrupUSDG Spoke - syrupUSDG collateral, USDG credit lines to the Global
      // Dollar and Core Hubs. Same Spoke ABI as the Bluechip Spoke.
      mapleSpoke: "0x774b9655413c34809c1f1b16b654465A89EBE989",
    },
    across: {
      spokePoolV2: "0x5c7BCd6E7De5423a257D81B442095A1a6ced35C5",
    },
    angle: {
      wstEthEurVault: "0x73aaf8694BA137a7537E7EF544fcf5E2475f227B",
    },
    autonolas: {
      veOlas: "0x7e01A500805f8A52Fad229b3015AD130A332B7b3",
    },
    azuro: {
      stAzur: "0x67f3228fD58f5A26D93a5dd0c6989b69c95618eB",
      vesting: "0xDd180c6387468E1Cb3D4a592016E8Fe0ae8Cc35f",
    },
    balancerV2: {
      ...deFiKitContracts.mainnet.balancerV2,
      bCow50Cow50Wsteth: "0x9bd702E05B9c97E4A4a3E47Df1e0fe7A0C26d2F1",
      bCow50Weth50Usdc: "0xf08D4dEa369C456d26a3168ff0024B904F2d8b91",
      bCow50Wnxm50Weth: "0x7c838b3Ed3C15a5d5032e809B8714f0aE5e9A821",
      bCow50Safe50Weth: "0xbF8868b754A77E90Ea68ffC0b5B10A7c729457E1",
      bCow50Bal50Eth: "0xf8F5B88328DFF3d19E5f4F11A9700293Ac8f638F",
    },
    balancerV3: {
      compositeLiquidityRouter: "0xb21A277466e7dB6934556a1Ce12eb3F032815c8A",
    },
    cap: {
      cUsd: "0xcCcc62962d17b8914c62D74FfB843d73B2a3cccC",
      stcUsd: "0x88887bE419578051FF9F4eb6C858A951921D8888",
    },
    chainlink: {
      router: "0x80226fc0Ee2b096224EeAc085Bb9a8cba1146f7D",
    },
    convex: {
      ...deFiKitContracts.mainnet.convex,
      claimZap: "0x3f29cB4111CbdA8081642DA1f75B3c12DECf2516",
      cvxCrvStakingWrapper: "0xaa0C3f5F7DFD688C6E646F66CD2a6B66ACdbE434",
    },
    curve: {
      ...deFiKitContracts.mainnet.curve,
      steCrvPool: "0xDC24316b9AE028F1497c275EB9192a3Ea0f67022",
      steCrvPoolGauge: "0x182B723a58739a9c974cFDB385ceaDb237453c28",
      osEthRethPool: "0xe080027Bd47353b5D1639772b4a75E9Ed3658A0d",
      osEthRethGauge: "0x63037a4e3305d25D48BAED2022b8462b2807351c",
      cDaicUsdcPool: "0xA2B47E3D5c44877cca798226B7B8118F9BFb7A56",
      cDaicUsdcGauge: "0x7ca5b0a2910B33e9759DC7dDB0413949071D7575",
      cDaicUsdcZap: "0xeB21209ae4C2c9FF2a86ACA31E123764A3B6Bc06",
      x3CrvPool: "0xbEbc44782C7dB0a1A60Cb6fe97d0b483032FF1C7",
      x3CrvGauge: "0xbFcF63294aD7105dEa65aA58F8AE5BE2D9d0952A",
      cvxEthPool: "0xB576491F1E6e5E62f1d8F26062Ee822B40B0E0d4",
      ankrEthPool: "0xA96A65c051bF88B4095Ee1f2451C2A9d43F53Ae2",
      stEthNgfPool: "0x21E27a5E5513D6e65C4f830167390997aA84843a",
      stEthNgfGauge: "0x79F21BC30632cd40d2aF8134B469a0EB4C9574AA",
      ghoBtcWstePool: "0x8Cd52ee292313C4D851e71A7064F096504aB3eE9",
      ghoBtcWsteGauge: "0x6373E119F2A1Fd081249BC16FE7FEA1F6b3A4Ca8",
      oEthCrvPool: "0x94B17476A93b3262d87B9a326965D1E91f9c13E7",
      oEthCrvGauge: "0xd03BE91b1932715709e18021734fcB91BB431715",
      crvUsdtWbtcWethPool: "0xf5f5B97624542D72A9E06f04804Bf81baA15e2B4",
      crvUsdtWbtcWethGauge: "0xF29FfF074f5cF755b55FbB3eb10A29203ac91EA2",
      crvUsdUsdtPool: "0x390f3595bCa2Df7d23783dFd126427CCeb997BF4",
      crvUsdUsdtGauge: "0x4e6bB6B7447B7B2Aa268C16AB87F4Bb48BF57939",
      sDaiUsdmPool: "0x425BfB93370F14fF525aDb6EaEAcfE1f4e3b5802",
      sDaiUsdmGauge: "0xcF5136C67fA8A375BaBbDf13c0307EF994b5681D",
      usdeUsdcPool: "0x02950460E2b9529D0E00284A5fA2d7bDF3fA4d72",
      usdeDaiPool: "0xF36a4BA50C603204c3FC6d2dA8b78A7b69CBC67d",
      mtEthenaPool: "0x167478921b907422F8E88B43C4Af2B8BEa278d3A",
      crvUsdUsdcPool: "0x4DEcE678ceceb27446b35C672dC7d61F30bAD69E",
      crvUsdUsdcGauge: "0x95f00391cB5EebCd190EB58728B4CE23DbFa6ac1",
      ethxfPool: "0x59Ab5a5b5d617E478a2479B0cAD80DA7e2831492",
      ethxfGauge: "0x7671299eA7B4bbE4f3fD305A994e6443b4be680E",
      ankrCrvPool: "0xA96A65c051bF88B4095Ee1f2451C2A9d43F53Ae2",
      ankrCrvGauge: "0x6d10ed2cF043E6fcf51A0e7b4C2Af3Fa06695707",
      btcGhoEthPool: "0x8a4f252812dFF2A8636E4F7EB249d8FC2E3bd77f",
      btcGhoEthGauge: "0x1E4B83f6bFE9dbeB6d5b92a5237E5c18a44176f4",
      wethRethPool: "0x9EfE1A1Cbd6Ca51Ee8319AFc4573d253C3B732af",
      wethRethGauge: "0xFB5B02863E2917AE1662598F7eBdE60AFEaFe84e",
      oEthWethPool: "0xcc7d5785AD5755B6164e21495E07aDb0Ff11C2A8",
      oEthWethGauge: "0x36cC1d791704445A5b6b9c36a667e511d4702F3f",
      weethNgPool: "0xDB74dfDD3BB46bE8Ce6C33dC9D82777BCFc3dEd5",
      weethNgGauge: "0x053df3e4D0CeD9a3Bf0494F97E83CE1f13BdC0E2",
      rlUsdUsdcPool: "0xD001aE433f254283FeCE51d4ACcE8c53263aa186",
      rlUsdUsdcGauge: "0xFc3212Bd9Ad9A28Da6B2bd50a2918969C126894F",
      ethPlusEthPool: "0x2c683fAd51da2cd17793219CC86439C1875c353e",
      // USDG/USDC CurveStableSwapNG pool: coins(0) USDG, coins(1) USDC
      usdgUsdcPool: "0xc061caa073f3d95F80f8e5428d32D2d76F5e1622",
    },
    enzyme: {
      depositWrapper2: "0x65BbAD6545B7ac9C30Fb0f07e64e25106Bf05eEc",
      divaStEthVault: "0x648B8d2340842a7040680915c4dAb89382eeEDA9",
      ethxHyperloopVaultComptrollerProxy:
        "0x251d885bC93BA2120A8376DA71a45189a228e3ef",
    },
    ethena: {
      sUsde: "0x9D39A5DE30e57443BfF2A8307A4256c8797A3497",
      sEna: "0x8bE3460A480c80728a8C4D7a5D5303c85ba7B3b9",
    },
    etherfi: {
      liquidEthYieldVaultTeller: "0x9AA79C84b79816ab920bBcE20f8f74557B514734",
      marketNeutralUsdVaultTeller: "0x4DE413a26fC24c3FC27Cc983be70aA9c5C299387",
      atomicQueue: "0xD45884B592E316eB816199615A95C182F75dea07",
      depositAdapter: "0xcfC6d9Bd7411962Bfe7145451A7EF71A24b6A7A2",
      weEth: "0xCd5fE23C85820F7B72D0926FC9b05b43E359b7ee",
      liquidityPool: "0x308861A430be4cce5502d0A12724771Fc6DaF216",
      withdrawRequestNft: "0x7d5706f6ef3F89B3951E23e557CDFBC3239D4E2c",
      kingDistributor: "0x6Db24Ee656843E3fE03eb8762a54D86186bA6B64",
      redemptionManager: "0xDadEf1fFBFeaAB4f68A9fD181395F68b4e4E7Ae0",
      withdrawalAdapter: "0xFbfe6b9cEe0E555Bad7e2E7309EFFC75200cBE38",
      assistant: "0xd45cB5B6791156f657D682b3c70689980f4fe8D5", // onchain-accounting exit assistant (delegatecall)
      assistedBalanceAdapter: "0xd074FAf8D8f2909BE3E6D51c219916065c5d870A", // onchain-accounting withdrawal-queue adapter (ADR 0030)
    },
    euler: {
      eVault: "0x8Ff1C814719096b61aBf00Bb46EAd0c9A529Dd7D",
    },
    gyroscope: {
      sGyd: "0xeA50f402653c41cAdbaFD1f788341dB7B7F37816",
    },
    idle: {
      stEthCdo: "0x34dCd573C5dE4672C8248cd12A99f875Ca112Ad8",
      wstEthAaGauge: "0x675eC042325535F6e176638Dd2d4994F645502B9",
      distributorProxy: "0x074306bc6a6fc1bd02b425dd41d742adf36ca9c6",
    },
    kelp: {
      lrtDepositPool: "0x036676389e48133B63a802f8635AD39E752D375D",
      lrtWithdrawalManager: "0x62De59c08eB5dAE4b7E6F7a8cAd3006d6965ec16",
      hgEthAdapter: "0xB185D98056419029daE7120EcBeFa0DbC12c283A",
      merklDistributor: "0x9bB6d4b928645EdA8f9C019495695BA98969eFF1", // Merkl distributor for Kelp EIGEN rewards
    },
    kpk: {
      shares: "0xbf7d1dd7aedE0841f563584E39cA8b69F4Ca29B1", // Shares contract implementation
    },
    kyberswap: {
      metaAggregationRouterV2: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5",
    },
    lido: {
      ...deFiKitContracts.mainnet.lido,
      vestingEscrow: "0x484FD04c598A095360DF89bF85AB34c37127AA39",
      aragonVoting: "0x2e59A20f205bB85a89C53f1936454680651E618e",
    },
    maple: {
      syrupRouter: "0xF007476Bb27430795138C511F18F821e8D1e5Ee2", // SyrupRouter (syrupUSDT)
      syrupPool: "0x356B8d89c1e1239Cbbb9dE4815c39A1474d5BA7D", // syrupUSDT Maple Pool
    },
    maverickV2: {
      rewardRouter: "0xc0C3BC532690af8922a2f260c6e1dEb6CFaB45A0",
      position: "0x116193c58B40D50687c0433B2aa0cC4AE00bC32c",
    },
    merkl: {
      angleDistributor: "0x3Ef3D8bA38EBe18DB133cEc108f4D14CE00Dd9Ae",
    },
    mStableV2: {
      stkMta: "0x8f2326316eC696F6d023E37A9931c2b2C177a3D7",
    },
    nexus: {
      wNxm: "0x0d438F3b5175Bebc262bF23753C1E53d03432bDE",
      ramm: "0xcafea54f03E1Cc036653444e581A10a43B2487CD",
      stakingPool: "0xF3745f76C137738b0371a820A098fC678672660a", // Pool #2 (used as a general case)
      tokenController: "0x5407381b6c251cFd498ccD4A1d877739CB7960B8",
      rwiv: "0xcAFeAA466736ac01e0AC9Ca72644beF348694731",
      assistedBalanceAdapter: "0x535861D4f3AE8eC84d0aEd11134fF5F992b47F8D", // onchain-accounting staking-pools adapter (ADR 0030)
    },
    notionalV3: {
      nProxy: "0x6e7058c91F85E0F6db4fc9da2CA41241f5e4263f",
    },
    oiv: {
      shares: "0x909DD020c37a00cD35Bb2d1948D0BEbC4254BA8f", // kpk Shares Implementation
      leverage: "0xF61702b7d5ED38e5CDF73296Ae31c9b90aE8927D",
    },
    origin: {
      oEthZapper: "0x9858e47BCbBe6fBAC040519B02d7cd4B2C470C66",
      armOethWeth: "0x6bac785889A4127dB0e0CeFEE88E0a9F1Aaf3cC7",
      armWeth: "0x68025A4615407993A680102b08a23A61D11C657C", // WETH ARM (MultiAssetARM proxy, impl 0xE0dbA0EF9a1C7DF2A94386a3187E9360e1B2c1fb); ABI is the implementation's
      armWethAssistant: "0xfb700f422Aeea701B721983d515c4D4B7dE1cD5E", // onchain-accounting WETH ARM redeem assistant (delegatecall)
      armWethAssistedBalanceAdapter:
        "0x87fEECcF22B9CE436E71c3921d6124957abc119F", // onchain-accounting WETH ARM redeem-request adapter (ADR 0030)
      oEthVault: "0x39254033945AA2E4809Cc2977E7087BEE48bd7Ab",
      oEth: "0x856c4Efb76C1D1AE02e20CEB03A2A6a08b0b8dC3",
    },
    pancakeSwapV3: {
      smartRouter: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
    },
    pendle: {
      routerV4: "0x888888888889758F76e7103c6CbF23ABbF58F946",
    },
    pods: {
      ethAdapter: "0x4AAD0755eFd63F4e9B7Fac19Bd426db4a0d9b5E8",
      ethoriaVault: "0x5FE4B38520e856921978715C8579D2D7a4d2274F",
    },
    resolv: {
      wstUsr: "0x1202F5C7b4B9E47a1A484E8B270be34dbbC75055",
    },
    rysk: {
      // Generic ABIs (implementations) reused for the concrete Rysk physical
      // vaults, option handlers and Authorities via targetAddress in the
      // policy (see @/addresses/eth `rysk`).
      authority: "0x50efA1d9e5f8463A96e771CcE167E78E406E906f", // Authority implementation (kpkWETHUSDC)
      physicalLiquidityPool: "0x6b6e675c9917b2E4E5Cd4F5eb8e488687bEd55D6", // PhysicalLiquidityPool implementation (kpkWETHUSDC)
      physicalOptionHandler: "0x043756c1d6F73BAD406fFc9a656761B260C14482", // PhysicalOptionHandler implementation (kpkWETHUSDC)
    },
    sablier: {
      v2LockUpDyn: "0x7CC7e125d83A581ff438608490Cc0f7bDff79127",
    },
    safe: {
      singleton: "0xd9Db270c1B5E3Bd161E8c8503c55cEABeE709552", // GnosisSafe Implementation
      tokenLock: "0x0a7CB434f96f65972D46A5c1A64a9654dC9959b2",
      ecosystemAirdrop: "0x29067F28306419923BCfF96E37F95E0f58ABdBBe",
      userAirdrop: "0xA0b937D5c8E32a80E3a8ed4227CD020221544ee6",
      userAirdropSep5: "0xC0fde70A65C7569Fe919bE57492228DEE8cDb585",
    },
    siloV2: {
      router: "0x8658047e48CC09161f4152c79155Dac1d710Ff0a",
    },
    snapshot: {
      delegation: "0x469788fE6E9E9681C6ebF3bF78e7Fd26Fc015446",
    },
    sommelier: {
      turboDivEth: "0x6c1edce139291Af5b84fB1e496c9747F83E876c9",
    },
    spark: {
      ...deFiKitContracts.mainnet.spark,
      sparkRewards: "0x7ac96180C4d6b2A328D3a19ac059D0E7Fc3C6d41",
      stSpk: "0xc6132FAF04627c8d05d6E759FAbB331Ef2D8F8fD",
      litePsmUsdcA: "0xf6e72Db5454dd049d0788e411b06CfAF16853042", // USDC <-> DAI
    },
    stakeWiseV3: {
      ...deFiKitContracts.mainnet.stakeWiseV3, // generic `vault` contract; individual vaults are scoped via targetAddress using the addresses in @/addresses/eth
      assistant: "0x13845Fc9DFfDf1AFb8B1Cf22eA298C01C8d7F71B", // onchain-accounting exit assistant (delegatecall)
      assistedBalanceAdapter: "0x662F43D46b10D57C5F1970684BD0e35CD3e5DFa7", // onchain-accounting exit-queue adapter (ADR 0030)
    },
    stargate: {
      poolNative: "0x77b2043768d28E9C9aB44E1aBfC95944bcE57931",
      poolUsdc: "0xc026395860Db2d07ee33e05fE50ed7bD583189C7",
      poolUsdt: "0x933597a323Eb81cAe705C5bC29985172fd5A3973",
    },
    sushiSwap: {
      router: "0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F",
      routeProcessor3: "0x827179dD56d07A7eeA32e3873493835da2866976",
      routeProcessor32: "0x5550D13389bB70F45fCeF58f19f6b6e87F6e747d",
    },
    theGraph: {
      staking: "0xF55041E37E12cD407ad00CE2910B8269B01263b9",
      proxy: "0x01cDC91B0A9bA741903aA3699BF4CE31d6C5cC06",
    },
    uniswap: {
      uni: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984",
      permit2: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
    },
    uniswapV2: {
      router2: "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D",
    },
    uniswapV4: {
      positionManager: "0xbD216513d74C8cf14cf4747E6AaA6420FF64ee9e",
    },
    upshift: {
      maxiUsr: "0xdA89af5bF2eb0B225d787aBfA9095610f2E79e7D",
    },
    votium: {
      bribe: "0x19BBC3463Dd8d07f55438014b021Fb457EBD4595",
    },
    yieldBasis: {
      ybWeth: "0x2B9c9f3BdcEb5d8E36a4704F08a78Fca53343cEa", // yb-WETH LT (market 10), Curve WETH/crvUSD pool 0x656341Ef90b622c6634e0573772FfB7f3669b9f3
      ybWethGauge: "0xd829456FD63Ada7DE0657714A3A7A26DE403E3D8", // yb-WETH LiquidityGauge (ERC-4626 over yb-WETH, YB emissions): LT.staker() and the factory's market 10 entry
    },
    yo: {
      edgeVault: "0x5DD8BFa6C5C68D05d25EF6143E05C11E26c4cDB7", // yoUSD Edge (USDC) - TransparentUpgradeableProxy, impl YoVault 0xc84a6E01BFF58996540F1ABC22355A9DFE0d78DC. ABI is the subset in use, not the full YoVault ABI
    },
  },
  gnosis: {
    ...deFiKitContracts.gnosis,
    azuro: {
      lpAzrXdai: "0x204e7371Ade792c5C006fb52711c50a7efC843ed",
    },
    balancerV2: {
      ...deFiKitContracts.gnosis.balancerV2,
      bCowAmm50Weth50Gno: "0x079d2094e16210c42457438195042898a3CFF72d",
      bCowAmm50wstEth50sDai: "0x5089007DEC8E93f891dcB908c9E2Af8d9DEdb72E",
      bCowAmm50Gno50Olas: "0xD7f99B1CDa3EeCf6b6eAa8a61ed21d061E745400",
      bCowAmm50Gno50Cow: "0x71663f74490673706D7b8860B7D02b7c76160bAe",
      bCow50Gno50Safe: "0xAD58D2Bc841Cb8e4f8717Cb21e3FB6c95DCBc286",
      eclpBcspxSdaiGauge: "0xbcF4969d4dc6Cb86Ce0B8a101d220b558F14739C",
    },
    balancerV3: {
      compositeLiquidityRouter: "0x6eaD84Af26E997D27998Fc9f8614e8a19BB93938",
      router: "0x4eff2d77D9fFbAeFB4b141A3e494c085b3FF4Cb5",
    },
    chainlink: {
      router: "0x4aAD6071085df840abD9Baf1697d5D5992bDadce",
    },
    curve: {
      x3CrvPool: "0x7f90122BF0700F9E7e1F688fe926940E8839F353",
      crvEureUsdPool: "0x056C6C5e684CeC248635eD86033378Cc444459B0",
      crvEureUsdGauge: "0xd91770E868c7471a9585d1819143063A40c54D00",
      crvEureUsdZap: "0xE3FFF29d4DC930EBb787FeCd49Ee5963DADf60b6",
      eureEurc: "0x845C8bc94610807fCbaB5dd2bc7aC9DAbaFf3c55",
    },
    hyperdrive: {
      wstEthLp: "0x2f840f1575EE77adAa43415Ac5953F7Db9F8C6ba",
      wxdaiSdaiLp: "0xEe9BFf933aDD313C4289E98dA80fEfbF9d5Cd9Ba",
    },
    oiv: {
      navCalculator: "0x7C90871c0bd3eb276712f9f783F30Bfaf215Be64", // prod navCalculator implementation
    },
    pooltogether: {
      przWxdai: "0xBB7E99abCCCE01589Ad464Ff698aD139b0705d90",
      prizePoolTwabRewards: "0x0D51a33975024E8aFc55fde9F6b070c10AA71Dd9",
    },
    stakeWiseV3: {
      ...deFiKitContracts.gnosis.stakeWiseV3,
      genesis: "0x4b4406Ed8659D03423490D8b62a1639206dA0A7a",
      serenita: "0x00025C729A3364FaEf02c7D1F577068d87E90ba6",
      nedo: "0x2Cd404D9d75436e7d6dDbCcc2fB9cF7C06941BF1",
      axol: "0x33C346928eD9249Cf1d5fc16aE32a8CFFa1671AD",
      stakecat: "0xe0A342ED4e0F0dBe97C4810534CfCB6550EA017D",
      stakesaurus: "0x3CB4692177525dB38D983DA0445d4EB25C3826dE",
      seednode: "0x9eeB6be79899CfE45018866A2113c6b77fa96F35",
    },
    stargate: {
      poolNative: "0xe9aBA835f813ca05E50A6C0ce65D0D74390F7dE7",
      poolUsdc: "0xB1EeAD6959cb5bB9B20417d6689922523B2B86C3",
    },
    uniswap: {
      permit2: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
    },
  },
  optimism: {
    ...deFiKitContracts.optimism,
    across: {
      spokePool: "0x6f26Bf09B1C792e3228e5467807a900A503c0281",
    },
    curve: {
      x3CrvPool: "0x1337BedC9D22ecbe766dF105c9623922A27963EC",
      crvUsdUsdcPool: "0x03771e24b7C9172d163Bf447490B142a15be3485",
      crvUsdUsdcePool: "0x05FA06D4Fb883F67f1cfEA0889edBff9e8358101",
      sUsd3CrvPool: "0x061b87122Ed14b9526A813209C8a59a633257bAb",
    },
    oiv: {
      navCalculator: "0x7C90871c0bd3eb276712f9f783F30Bfaf215Be64", // prod navCalculator implementation
    },
    stargate: {
      poolUsdc: "0xcE8CcA271Ebc0533920C83d39F417ED6A0abB7D0",
      poolUsdt: "0x19cFCE47eD54a88614648DC3f19A5980097007dD",
    },
  },
  arbitrumOne: {
    ...deFiKitContracts.arbitrumOne,
    across: {
      bridge: "0xe35e9842fceaCA96570B734083f4a58e8F7C5f2A",
    },
    balancerV3: {
      compositeLiquidityRouter: "0xC1A64500E035D9159C8826E982dFb802003227f0",
    },
    chainlink: {
      router: "0x141fa059441E0ca23ce184B6A78bafD2A517DdE8",
    },
    compoundV3: {
      ...deFiKitContracts.arbitrumOne.compoundV3,
      comet: "0x2416101cFd4aD12cA2D5b3E58419073c7D78d857", // CometWithExtendedAssetList
    },
    euler: {
      eVault: "0x832fF4011A3164ea76ceA06A313EE0B6CD72ba96",
      vaultConnector: "0x6302ef0F34100CDDFb5489fbcB6eE1AA95CD1066",
      termsOfUseSigner: "0x8259735562F02356CcEf2577c60A63391d6F48e4",
      claimAll: "0x273d0d19eaC2861FCF6B21893AD6d71b018E25aB",
      rEul: "0xFA31599a4928c2d57C0dd77DFCA5DA1E94E6D2D2",
      oftAdapter: "0x174834a9DE4C2f0c13c7353e62C229E8D607c808", // OFT adapter used to bridge EUL via LayerZero
    },
    fluid: {
      ...deFiKitContracts.arbitrumOne.fluid,
      fluidDexT1: "0x2886a01a0645390872a9eb99dAe1283664b0c524", // DEX_ID = 5, token0 = FLUID, token1 = ETH
    },
    gmx: {
      exchangeRouter: "0x602b805EedddBbD9ddff44A7dcBD46cb07849685",
    },
    gyroscope: {
      sGyd: "0xeA50f402653c41cAdbaFD1f788341dB7B7F37816",
      stSgyd: "0xb4C19C1b16881A6d1d781264f0f8C0237D8Be0C7",
    },
    merkl: {
      angleDistributor: "0x3Ef3D8bA38EBe18DB133cEc108f4D14CE00Dd9Ae",
    },
    morpho: {
      ...deFiKitContracts.arbitrumOne.morpho,
      vault: "0x390c1bb01F3F627144a40617e287d4cE3D5aBCfa", // Vault V2 (Gauntlet USDG Premium), for the ERC-4626 ABI
    },
    oiv: {
      navCalculator: "0x7C90871c0bd3eb276712f9f783F30Bfaf215Be64", // prod navCalculator implementation
      shares: "0x729Fb58a61a6f8349657fBc9f17BA4D36C9e72fC", // kpk Shares Implementation
    },
    pendle: {
      routerV4: "0x888888888889758F76e7103c6CbF23ABbF58F946",
    },
    spark: {
      sUSDC: "0x940098b108fB7D0a7E374f6eDED7760787464609",
      psm3: "0x2B05F8e1cACC6974fD79A673a341Fe1f58d27266",
    },
    stargate: {
      poolNative: "0xA45B5130f36CDcA45667738e2a258AB09f4A5f7F",
      poolUsdc: "0xe8CDF27AcD73a434D661C84887215F7598e7d0d3",
      poolUsdt: "0xcE8CcA271Ebc0533920C83d39F417ED6A0abB7D0",
    },
    uniswapV2: {
      router2: "0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24",
    },
  },
  base: {
    ...deFiKitContracts.base,
    across: {
      spokePool: "0x09aea4b2242abC8bb4BB78D537A67a245A7bEC64",
    },
    balancerV3: {
      compositeLiquidityRouter: "0x9dA18982a33FD0c7051B19F0d7C76F2d5E7e017c",
    },
    chainlink: {
      router: "0x881e3A65B4d4a04dD529061dd0071cf975F58bCD",
    },
    merkl: {
      angleDistributor: "0x3Ef3D8bA38EBe18DB133cEc108f4D14CE00Dd9Ae",
    },
    oiv: {
      navCalculator: "0x7C90871c0bd3eb276712f9f783F30Bfaf215Be64", // prod navCalculator implementation
    },
    pancakeSwapV2: {
      router: "0x8cFe327CEc66d1C090Dd72bd0FF11d690C33a2Eb",
    },
    stargate: {
      poolNative: "0xdc181Bd607330aeeBEF6ea62e03e5e1Fb4B6F7C7",
      poolUsdc: "0x27a16dc786820B16E5c9028b75B99F6f604b5d26",
    },
    sushiSwap: {
      routeProcessor4: "0x0389879e0156033202C44BF784ac18fC02edeE4f",
    },
  },
  avalanche: {
    across: {
      spokePool: "0xFE9D541c92E4e90437C7152A00244886dE37a658", // proxy; ABI = Universal_SpokePool implementation 0x7a6122b88da543b5b62ef3453070d1929b035146
    },
    aaveV3: {
      poolV3: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    },
    aaveV4: {
      mainSpoke: "0x435272CefF93a1E657E8ABfdf0A13e95900A3a56",
    },
    cowSwap: {
      gpv2VaultRelayer: "0xC92E8bdf79f0507f65a392b0ab4667716BFE0110",
      orderSigner: "0x23dA9AdE38E4477b23770DeD512fD37b12381FAB",
    },
    merkl: {
      angleDistributor: "0x3Ef3D8bA38EBe18DB133cEc108f4D14CE00Dd9Ae",
    },
  },
} as const

export default defineConfig({
  rpc: {
    mainnet: "https://ethereum-rpc.publicnode.com",
    gnosis: "https://rpc.gnosischain.com/",
    //gnosis: "https://rpc.ankr.com/gnosis"
    optimism: "https://optimism-rpc.publicnode.com",
    arbitrumOne: "https://arb1.arbitrum.io/rpc",
    base: "https://base-rpc.publicnode.com",
    avalanche: "https://api.avax.network/ext/bc/C/rpc",
  },
  contracts,
})
