export interface EducationSection {
  number: string;
  title: string;
  subtitle: string;
  paragraphs: string[];
  bullets?: { label: string; detail: string }[];
  callout?: { title: string; text: string };
}

export const EDUCATION_INTRO = {
  eyebrow: 'Fampianarana fototra',
  headline: 'AKANGA MALAGASY',
  subheadline: 'Torolalana feno momba ny Trading sy ny Arbitrage Triangulaire',
  openingNote:
    'Vakio tsara ary miadana ity fampianarana ity alohan’ny hidirana amin’ny simulateur. Ny fahalalana no fiarovana voalohany indrindra amin’ny tsenam-bola crypto.',
};

export const EDUCATION_SECTIONS: EducationSection[] = [
  {
    number: '01',
    title: 'Ny dikan’ny Trading',
    subtitle: 'Famaritana tsotra sy mazava',
    paragraphs: [
      'Ny trading dia fividianana sy fivarotana fananana ara-bola toy ny vola nomerika (cryptomonnaies: BTC, ETH, SOL, XRP, DOGE) amin’ny tsena iraisam-pirenena mba hahazoana tombony avy amin’ny fiovan’ny vidiny.',
      'Raha ampitahaina amin’ny fampiasam-bola maharitra (investissement na HODL) izay mitazona vola mandritra ny volana na taona maro, ny trading dia mifantoka kokoa amin’ny hetsika fohy sy antonony eny amin’ny tsena. Ny trader tsirairay dia mijery ny elanelam-bidy (spread), ny hafainganan’ny fiovan’ny vidiny (volatilité), ary ny fotoana tsara indrindra hidirana sy hivoahana.',
      'Amin’ny tsenan’ny crypto, misokatra 24 ora amin’ny 24 ora ary 7 andro amin’ny 7 andro ny varotra. Izany no mahatonga ny fahafaha-manao ho maro, nefa koa mitaky fahamalinana sy fitsipika hentitra.',
    ],
    bullets: [
      {
        label: 'Mpividy (Acheteur / Long)',
        detail: 'Mividy rehefa ambany ny vidiny ary manantena hiakatra izany vao mivarotra.',
      },
      {
        label: 'Mpivarotra (Vendeur / Short)',
        detail: 'Mivarotra amin’ny vidiny ambony ary mividy indray rehefa midina ny tsena.',
      },
      {
        label: 'Arbitragiste',
        detail: 'Manararaotra ny fahasamihafan’ny vidin’ny vola iray amin’ny paire na tsena samy hafa.',
      },
    ],
  },
  {
    number: '02',
    title: 'Ny fototry ny Trading',
    subtitle: 'Andry iankinan’ny mpivarotra matihanina',
    paragraphs: [
      'Tsy kisendrasendra na filokana ny trading raha atao amin’ny fomba matihanina. Misy andry telo lehibe tsy maintsy fehezina: ny fanadihadiana ny tsena (analyse), ny fitantanana ny vola (money management), ary ny fifehezana ny fihetseham-po (psychologie).',
      'Eo amin’ny crypto, ny stablecoin toa ny USDT (Tether) no matetika ampiasaina ho refin’ny sanda (unité de référence) satria mitovy vidy amin’ny dolara amerikana izy. Manampy anao handrefy mazava ny tombony na ny fatiantoka ny fampiasana ny USDT.',
    ],
    bullets: [
      {
        label: 'Liquidité (Fahabetsahan’ny vola mivezivezy)',
        detail: 'Arakaraka ny maha-betsaka ny mpividy sy mpivarotra no maha-haingana ny fanatanterahana ny baiko (ordre).',
      },
      {
        label: 'Spread sy Frais (Sara)',
        detail: 'Misy saram-barotra kely isaky ny fifanakalozana. Tsy maintsy ambony noho ny totalin’ny frais ny tombony vao tena misy profit.',
      },
      {
        label: 'Discipline (Fitsipika)',
        detail: 'Manaraka ny drafitra napetraka mialoha fa tsy entin’ny tahotra (fear) na ny fitiavam-bola tafahoatra (greed).',
      },
    ],
  },
  {
    number: '03',
    title: 'Ny Risque sy ny Fitantanana ny Renivola',
    subtitle: 'Arovy aloha ny renivola vao mitady tombony',
    paragraphs: [
      'Ny tsena crypto dia fantatra amin’ny fihetsehana mafy sy haingana (volatilité avo). Na ny paikady tsara indrindra aza dia mety handalo fotoana fatiantoka raha tsy voafehy ny risika. Noho izany, ny lalàna volamena voalohany dia: aza mampiasa vola tsy zaka very mihitsy.',
      'Ny fitantanana ny renivola (capital management) dia midika fa tsy apetraka amin’ny transaction tokana daholo ny Solde manontolo. Amin’ny fampizarana ny Investissement ho ampahany kely kokoa isaky ny cycle, dia mbola manana fahafahana manarina sy manohy foana ianao na dia misy fiovan’ny tsena tampoka aza.',
    ],
    bullets: [
      {
        label: 'Risque de volatilité',
        detail: 'Mety hiova ao anatin’ny segondra vitsy ny vidin’ny coin ka manova ny tombony novinavinaina.',
      },
      {
        label: 'Slippage (Fisolosoloan’ny vidiny)',
        detail: 'Ny elanelana eo amin’ny vidiny hita teo amin’ny efijery sy ny vidiny tena nanatanterahana ny baiko.',
      },
      {
        label: 'Fizarana Investissement',
        detail: 'Ohatra: raha 460 000 Ar ny Solde, aleo mampiasa 10% hatramin’ny 30% isaky ny cycle mba hitazonana fiarovana.',
      },
      {
        label: 'Fampiasana Mode Démo',
        detail: 'Ilaina ny manao simulation mandritra ny fotoana ampy hahatakarana ny mekanisma alohan’ny handinihana tsena tena izy.',
      },
    ],
    callout: {
      title: 'Fampitandremana manan-danja',
      text: 'Ny fampiharana AKANGA dia simulateur éducatif (Mode Démo) fotsiny. Tsy misy vola tena izy mivezivezy, ary tsy misy torohevitra ara-bola (conseil financier) omena eto.',
    },
  },
  {
    number: '04',
    title: 'Ny Profit (Ny Tombony)',
    subtitle: 'Ahoana no ahazoana sy itahirizana tombony',
    paragraphs: [
      'Ny profit dia ny elanelana miabo eo amin’ny vola azonao rehefa vita ny cycle iray sy ny vola nampidirinao tamin’ny voalohany (rehefa nesorina ny saram-barotra rehetra).',
      'Ao amin’ny trading triangulaire, na dia kely aza ny isan-jato isaky ny cycle (ohatra +0.4% hatramin’ny +1.8%), dia afaka mitombo miandalana izany rehefa atao matetika sy amim-pahamalinana (effet cumulé). Ny tanjona dia tsy ny hahazo tombony goavana ao anatin’ny indray mandeha, fa ny tsy miovaova sy azo antoka.',
    ],
    bullets: [
      {
        label: 'Take Profit amin’ny Ar',
        detail: 'Mamaritra sanda raikitra amin’ny Ariary tianao horaisina isaky ny cycle (ohatra: +1 500 Ar).',
      },
      {
        label: 'Take Profit amin’ny %',
        detail: 'Mamaritra isan-jato mifandraika amin’ny Investissement napetrakao (ohatra: +1.15%).',
      },
      {
        label: 'Fandraisana tombony (Claim)',
        detail: 'Rehefa tratra na mihoatra ny Take Profit napetrakao ny tombony vinavinaina, dia tsara ny maka azy haingana mba hiarovana ny vokatra.',
      },
    ],
  },
  {
    number: '05',
    title: 'Ny Perte (Ny Fatiantoka)',
    subtitle: 'Ahoana no itrangan’ny fatiantoka ary ahoana no ferana izany',
    paragraphs: [
      'Ny perte dia mitranga rehefa ambany noho ny vola nampidirinao ny vola miverina amin’ny faran’ny cycle. Mety hitranga izany noho ny fihenan’ny vidiny tampoka eo am-panaovana ny fifanakalozana, ny saram-barotra mihoatra ny elanelam-bidy (spread kely loatra), na ny fanapahan-kevitra maimaika.',
      'Ampahany voajanahary ao amin’ny trading ny fatiantoka. Ny maha-samy hafa ny trader maharitra amin’ny vao manomboka dia ny fahaizana mametra ny fatiantoka alohan’ny hihalehibiazany.',
    ],
    bullets: [
      {
        label: 'Mijery ny Net Profit foana',
        detail: 'Aza mivarotra na manao Claim raha mbola mena (miiba) ny vokatra vinavinaina aorian’ny frais.',
      },
      {
        label: 'Tsy manenjika fatiantoka',
        detail: 'Aza ampitomboina tampoka ny Investissement noho ny fahatezerana na faniriana hanarina haingana.',
      },
      {
        label: 'Fanaraha-maso amin’ny Historique',
        detail: 'Fakafakao matetika ny tabilao Historique mba hahita ny paire sy ny paramètre nahomby indrindra.',
      },
    ],
  },
  {
    number: '06',
    title: 'Ny Trading Triangulaire & Stratégie (ANS)',
    subtitle: 'Fitsipika voarindra sy fiasan’ny TS1 sy TS2',
    paragraphs: [
      'Ny Arbitrage Triangulaire (Triangle Spécial) dia paikady mampiasa vola telo (Ar, Coin A, ary Coin B) mba hamoronana faribolana mihidy. Manomboka amin’ny Ariary ny vola, mividy Coin A (-), avadika ho Coin B (+), ary averina ho Ar indray.',
      'Raha misy elanelam-bidy kely tsy mitovy eo amin’ny tsena, dia mamoaka tombony (profit net) ny fihodinana iray manontolo nefa miverina amin’ny sanda Ariary ihany ianao amin’ny farany.',
      'Ao amin’ity rafitra misy fitsipika mandeha ho azy ity (ANS — Analyse & Navigation Stratégique), ny robot dia misafidy ho azy ny Coin A (-) sy Coin B (+) isaky ny cycle (BTC, ETH, SOL, XRP, DOGE, PEPE, SUI, sns). Ny anjaranao dia ny manitsy ny Investissement (Ar), mametraka ny Take Profit (Ar na %), ary mifidy Robot Claim na Je Claim.',
    ],
    bullets: [
      {
        label: 'Dingana 1 · Ar → Coin A (-)',
        detail: 'Mampiasa ny Investissement Ariary hividianana ny Coin A (-) izay midina vidy.',
      },
      {
        label: 'Dingana 2 · Coin A (-) <> Coin B (+)',
        detail: 'Mivarotra ilay Coin A mba hahazoana Coin B (+) izay miakatra momentum.',
      },
      {
        label: 'Dingana 3 · Back to Ar',
        detail: 'Averina ho Ar indray ilay Coin B. Ny elanelana amin’ny Investissement no Profit na Perte.',
      },
      {
        label: 'Stratégie TS1 sy TS2',
        detail: 'Miasa mahaleo tena ny bot roa (TS1 sy TS2). Samy manana ny Take Profit sy ny cycle-ny avy izy ireo mba hampitomboana ny fahafahana mahita elanelam-bidy.',
      },
    ],
    callout: {
      title: 'Vonona hanomboka?',
      text: 'Tsindrio ny bokotra COMMENCER eo an-tampony havanana raha hiditra ao amin’ny sehatra "01. Triangle Spécial" sy hanandrana ny bot TS1 sy TS2.',
    },
  },
];
