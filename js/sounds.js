// 每座岛要用的读音清单。
// 读音的名字是“音节 + 声调”，对应 audio/ 里的同名 wav；ü 在文件名里写成 v，例如 üe2 是 audio/ve2.wav。
// 键是岛在 ISLES 里的序号，从 0 数。前两座岛只用 base，没有单独的一组。
const LISTS = {
  // 单韵母四声，所有岛都要用
  base: `a1 a2 a3 a4 o1 o2 o3 o4 e1 e2 e3 e4 i1 i2 i3 i4 u1 u2 u3 u4 ü1 ü2 ü3 ü4`,
  // 柠檬岛：b p m f
  2: `ba1 ba2 ba3 ba4 bi1 bo1 bu1 fa1 fo1 fu1 fu2 fu3 fu4 ma1 ma2 ma3 ma4 mi1 mo1 mu1 pa1 pi1 po1 po2
    po3 po4 pu1`,
  // 西瓜岛：d t n l
  3: `da1 da2 da3 da4 de1 di1 du1 la1 le1 li1 lu1 lu2 lu3 lu4 na1 ne1 ni1 ni2 ni3 ni4 nu1 ta1 te1 ti1
    ti2 ti3 ti4 tu1`,
  // 橘子岛：g k h
  4: `ge1 ke1 he1 ga1 gu1 ka1 ku1 ha1 hu1 gua1 kua1 hua1 guo1 kuo1 huo1 ge2 ge3 ge4 ku2 ku3 ku4 hu2
    hu3 hu4`,
  // 葡萄岛：j q x
  5: `ji1 qi1 xi1 ju1 qu1 xu1 jia1 qia1 xia1 ji2 ji3 ji4 qu2 qu3 qu4 xi2 xi3 xi4`,
  // 桃子岛：z c s
  6: `zi1 ci1 si1 za1 zu1 ca1 cu1 sa1 su1 zi2 zi3 zi4 ci2 ci3 ci4 si2 si3 si4`,
  // 椰子岛：zh ch sh r
  7: `zhi1 chi1 shi1 ri1 zha1 zhe1 zhu1 cha1 che1 chu1 sha1 she1 shu1 re1 ru1 zhi2 zhi3 zhi4 chi2 chi3
    chi4 shi2 shi3 shi4`,
  // 火龙果岛：y w
  8: `yi1 wu1 yu1 ya1 ye1 wa1 wo1 yi2 yi3 yi4 wu2 wu3 wu4 yu2 yu3 yu4`,
  // 雪梨岛：ai ei ui
  9: `ai1 ai2 ai3 ai4 ei1 ei2 ei3 ei4 ui1 ui2 ui3 ui4 bai1 pai1 dai1 kai1 gai1 bei1 fei1 hei1 dui1
    tui1 gui1 hui1 bo1 po1 fo1 de1 te1 ge1 ke1 he1`,
  // 草莓岛：ao ou iu
  10: `ao1 ao2 ao3 ao4 ou1 ou2 ou3 ou4 iu1 iu2 iu3 iu4 dao1 tao1 gao1 hao1 dou1 gou1 kou1 hou1 diu1
    liu1 niu1 jiu1 qiu1 de1 te1 ge1 ke1 he1 le1 ne1 ji1 qi1`,
  // 柿子岛：ie üe er
  11: `ie1 ie2 ie3 ie4 üe1 üe2 üe3 üe4 er1 er2 er3 er4 bie1 die1 tie1 jie1 qie1 xie1 jue1 que1 xue1
    xia4 xue3 hu2 die2 shu4 xue2 xi2 fei1 ji1 xiao3 niao3 bo1 de1 te1 qi1 xi1`,
};

export const PACKS = Object.fromEntries(Object.entries(LISTS).map(([n, list]) => [n, list.split(/\s+/)]));
export const clipUrl = (k) => new URL(`../audio/${k.replace('ü', 'v')}.wav`, import.meta.url);
