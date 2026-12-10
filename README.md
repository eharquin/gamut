<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/logo-dark.svg">
    <img src="docs/readme/logo-light.svg" alt="GAMUT" width="320">
  </picture>
</p>

<p align="center">
  <b>Geometric Algebra Multivector Unveiling Tool</b><br>
  Write multivector expressions, see them drawn, and drag them, in the browser.
</p>

<p align="center">
  <a href="https://eharquin.github.io/gamut/"><b>Open GAMUT</b></a>
  ·
  <a href="docs/specifications/language.md">Language</a>
  ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <a href="https://github.com/eharquin/gamut/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/eharquin/gamut"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="CITATION.cff"><img alt="Cite GAMUT" src="https://img.shields.io/badge/cite-CITATION.cff-green"></a>
</p>

<p align="center">
  <a href="https://eharquin.github.io/gamut/#scene=1.deflate-raw.3d74c1025708a81b5bac39f79bee480abda9b22bfd72b4b9f6a0d5f470435187.7Vjdbxs3DP9XBK4YNkM2YifZAAN5CNY9BOnQohm6DVsf6BN9x0UfB0nnjwT3vw_Sne3ESdqiy8OC-U2iKPJH8kfpdLeAuqSZR5jeboYXCqbgfDkyjY68oCI6PypKBAmFswuykZ39QD6wszAdS1A0Z8v70ho9GorkQ7Kt2JDt1iZtKwHrmtCjLSitciQzHKfRrHd4VWFNMIW5d2bYiQJImDmvyH_gwDNNMJ2jDpRgaecvIpkE3TZaS1AeyxKzUvQNSWBFqN85tvE1h1rjGqbQ2QUJGmekYQqb4bktKudhCthEtxOWmq5c4xPmreprDjGF8WDhrdXrLcIsueKbh2r7sbgaC47ru3rOM9mIOcEb7S6oOsWzb7YTxnVSA-ViEnk2nGqZxbkgmm03eMx6jyVE765pYyo4zQo20t9Yxequ28VdaG0PI3sonLVUxFx8sM4SSJiz1ls_afL2YdxfGt2_gNlKCJoV-Qv7E9oFhq-LPfRqM93Q8OSRZGSCTw4EPxD8ZRO89ET2aYYf_78Z3sH8QoL3Zg8M_28x3JN6mt8nB34f-P2y-f2ZE_z0wPDDJ8qLJvgT3-CthLnTKj9H__yYJt5g3D1Yf0jshCnQCk2taViUOBkaosi2HBbsi1QzCWwj-dpTV6z8dr0neerxPJyoB7t3zvvuS9ByqaJ3etNEGVX_QJZwzTbN0VrXQ5BgUyiab3pI3bbahfwk36Sok4ZNwr4Rv3SxiT62v-yvS7eZiBS4YCtQDAa52qJG9oPBSJwH8Wr1Shi3oCBFrCiviEK7QEGwjU6giGhLslEsK_KUlTaGo2uKKu-zYkaFMxTEYMAGS7bo14OBFMrj0gqFoSIlkwmb1NfCOqGdLclndCNo5Z1c3QJaNtuiKPZbts-dX6JP6VeNzxpXVDirAkzHEwnGqZQQ7VwNrQSDKzaN2TIrMcmwvSfL9Or3ddTN_KN6q3E0Ohona7viTXbFo1XtKYSvL95KnInx6PR-BvbZcvyMDi_H4qwv4XdHUhxJMfn-095PntP7ZOd9lb2PR6ef8X_6jP7fiTNxORbfissJtB_TlWHLBkva9u-xBEMRFcb8H01RKDzXPf0eb6tdU8muJzpx3zhSOC8MhyAIi0q4WJHPClZsW6XffLdbRiAhcszH4F57JzIumJZdc_R37y3gisObdAOGvVtNUcEG9TuNRbqiTiSUHlWT07avW3pWeyL9mE03-5uKeFVgEo0lhMotz-vau1XqXFLvKbBqdldfrMjk1uSySnfMAnVD9422u-L9bNOXhto4S8HWzsd8-VE6d3-H6ZHsx3_kcU-QuHTD7f9J1CDhxjkD0x8n7c7OG1dcJ-s9tgWHJvGI_KdO_Lb9Bw"><img src="docs/readme/cga-meeting-circles.gif" alt="Two circles in CGA(2): as one moves, their meet goes from a point pair to a tangent, then to an imaginary pair drawn dashed." width="800"></a>
</p>

GAMUT is a browser-based environment for geometric algebra. Each row of a
graph is an expression, such as `K = A ^ B ^ C` or `exp(-t / 2 * e12) >>> K`,
and the canvas draws what it means: vectors, points, lines, circles and their
intersections, updated as you type, drag or play a slider. It is developed as
part of PhD research, for geometric-algebra research, exploration and
learning.

## Three algebras

| VGA(2): vectors and rotations | PGA(2): points and lines | CGA(2): circles and inversions |
| :---: | :---: | :---: |
| [<img src="docs/readme/vga-reflections.png" alt="VGA(2): a vector reflected in two mirrors, and the rotor of the two reflections." width="260">](https://eharquin.github.io/gamut/#scene=1.deflate-raw.aed14ab47db72184a9fba8abad98d9170025e980dcabfb580771a060647109c0.7ZrbbuM2EIZfhZj6IikYI3GOqyIBgm4LBFhgFwmwbdHsxVgcy2x4UEnKzgG-6uv1oQpSspw4iTfdGoi76zt6MpoD59Mv2sodoCqo7xCyu-nyTEAG1hVdXakgR5QH67qjAoFDbs2ITJDWfCTnpTWQ7XAQNJBGzltLdKgpkPOQ3U0mHLAsCR2anGIyGUhv7cRVv8lxMcSSIIOBs3qrNnng0LdOkPsovewrgmyAylOsRFl3FkjHak2lFAfhsCgwOQVXEQcpCNUHK014K32p8AYyqOMCB4V9UpDBdHlq8qF1kAFWwc6MhaILW7lYc-v6VvoQ23j0h_dG3bQVJsuFvH3sNt-LLTGX4ea-n3WSTMC0p1Pvuqky9jMftjaGm-gGwoZoclLLOL5kjjMAJU29eD66D85e0TSSt0oKmFp_kSIM72cd3b920lSREuTWGMpDQgGMNQQcBlKptuX44f3jtl_a3H8oc8LBKynInZkf0YzQtzX9q6C-ceurirb2ntiMxHdvzfea76-Y791vm--6zDXeXyvee6-Pt5bOWcf06mG-t78GfQVAF-iH9ALSA6F6nvT91yd99Qhf870CfL9QyBPe-8_hffD6eDdCblYP87WQrwToLxVy69AUCw4th6_P-uoxviZ8BQh_oZQ3gD8r5kffNuDrH1X-94Qv_tb55vX5PmfIzv_-a63ja8q_nPKycqV6ivMJh4FVIr0Z-v1T_OA0htm7o4NIKWRA16hjhFGBvS1HA1XvW-RfmkCudFRPKr1PemB57h3WVk88unqWuLkDY1lpUMFZNb2RUkXNSysOV9LEz2iMbUrgYGIbSt42JdWXldanN2PTDaqtfrpd37HzWV8MjWCuCegvzc_WMWSVkYHVHbCO7nAWhsQ8GjGW-ZB19OUlx8tLrjus2SLPOthh0iTHCDZDZU0RL-626UzBsEBpol_HdFghR-RZx7A2HjOdLIVwNqU-Z8fM6A4LlTN1iv4NC2OZU_LCKAcsylRMxIKNYbsw4fd28g7QSN2OTEjX3gkD68bo4nBE5ZLHBeXWCA_ZEQdtRdwtZW0JEw4ar6WudAtdKYGDluaBcRva62qqE5pUzhy62zsx2myyvdlk6bp05P2XTzawY7bdPXi4AfMo7S4xIbLjBpONHmc7m4sz7y0xs55lzq3fCJuceWk2wuZnathfYg2OHTPNTk5OGC5OerDEpGbW-A5n259p93CJmf-MN2Nq1y1OerTEpEkB2PdML075Zpl99tgxO5_O9VM8JJiiwoJa0d7loCmgwJD-h0GQz50sG1U5nQpnK41obBiSY2MZhg-VVDNk-gcWxpbde9YwjVfEsJXlp0SvT2FMVOtt_TOP7wKHIEN6Dj6r8FF8RpLGtRY2h7E7wGvp38WzkJ87gQjKpUb1QWEeDyt7HAqHoqqDzfkWToo5k3oqpu3_QXm4yDGadjj4oR2flqWz11GoSZyTl6KaHTHDkHSSYlkM43FjhKqih0Ens6n-ZOLRU0yTxWZL60I6B1F8CP8K2TZv1r-ldUNOGNstITWZOGVUwOHWWg3ZYW8yi_PO5lcxelPbSPoqAkZu0eN_MvkH) | [<img src="docs/readme/pga-euler-line.png" alt="PGA(2): the Euler line of a triangle, through its orthocentre, centroid and circumcentre." width="260">](https://eharquin.github.io/gamut/#scene=1.deflate-raw.34da88e1097b567d7a4afed0c87ae907b84f6c67f539bfd71eaf0f37bd055125.7Zxtb9s2EMe_yoEzsi6VjSgPfdDgF7ZbFEELpFiKbkPbATR5lrlSpEBSadLW330gJdt58kNXDXNtvQnkE8U7Hn86_0lF_kKoTHFoKEm-TA9POUmINmknK6QTF8icNp08pSQiTKsLVE5o9RaNFVqRJI4Ix5FQ4rY1p4Zm6NBY3zcXGary3OFkEhGa50gNVQz9WeEwa8f-aFg5PB_THElCRkZn7dJkSUSG2nA0b4UVQ4kkGVFp0YcltTl1mPnQVSFlRLihaUpDI2cKjIjgSOVrLZR7Jmwu6RVJSNkviYikQ5QkIdPDnmJjbUhCaOH03JhKPNeF8THPmj4T1vlh3DlxpuTVLMJgORef7za7PRadUybc1fV22ghUjoYET1uXg8r9eG53WxrdlW9GuHbeZEQm_FwGc5gQKVR5sLh364z-iNOerJaCk6n1d8Hd-LrXi-vXTqooggOmlULmwtwTpRWSiIyElLMh-w9nd4e97uC-I8xJRKwUHM2pGlB1Qe0spm_q1FbNhrLA9vE9ySj5PmgAvwfw45MG8Q1AnFM7xjUYzwuTS2wfLaS8KeMN5dtP-eFuU16G2WiVDUR8Ta1SEb5YrRztNuGNHP_hEV8hx48bwBuhsqmIrytUAuOLZcpJw3jD-JYz_mi3GW-k-MYC_i065WQh3493m-9GiG8H4IuF-JPdBrwp4D8636lBVEsq-NP_H_DnhUQDfvIb1BvU_zPUm23xhu8fmu_lUmXH98QbvLcb7x3fEW_w3m68m83wHdhIYVJb5G2pdb4RmAff_40KX7glvuM74s1Tn00u5es-9XFI5WLEm03xBvEtR3zHt8UbxLcf8Q3YGN9AxBvANwDw71txTiIy0pKHl9_effAfTEbd_PW4R55OkhC8pJn_N9w8pYdt9M9o2tUzGqEcmtxgOU3hJbkblkVv6bUP-Z2r536rG89HFWbJGS2n908IqHoTLyIfhfKfqVK6CiEiyo9Cis9VSOVlubbh3b9pdkqrnebqJwiPnn624eHTe3WqgKorcEZQf3OBGyNo48aaoXIGoXXWioKRCcOKbGp92YqAKl6e8TYtOLRetIAaBKal75yaDvQgR5Oj4oIVkhpwY6OLdAwUAkYgbOhCKIUGcqN5wRy0KLx_z7h20Gv9Gs7bIgM9Kq-x1UXCQBWNHkFGre3AM0NTaPVaEbT6_s-g1SGTaElmD-eZxcvcoLX_PrM96JYBPmjHnZMI2gedk1-Wuz-q0X1_5v7Ae49XOj-u0flg5jxea-AnNfp-A11414ugH8Hgw3K3j2p0S6ELfdiDwXKXj2t0OYQuDGAPestdPqnRJYMu9GAP-stdPq2xQu3vn83rz_5-EgoAlU64gqOFDNGtuKvjgxozoP1EU_i6KutxXKdTP9VD-Loq73GdBewMuqAp_AV6uMLrUa3TPbj2zTKd75vfGkNhS_251uzXWdiYn30GX-FBDx5Cf0VZi-usa2xYgfegDw9hsMp1nbXtpR-0J4GtIuFxvSRUSmJ_f64uvJJIVkRRZ8V7ESreQwhJX-H3aY1-n0MXzmAPXpLJB78wUWlBU5xJxaOIZOgopy78NgRHy4zIK0n_5qZouyvY7hFregR0LvukQNAKtCoT3iERccIFSX1dL5KJV9b4qfwJiWoR94XQS2Ff-aWUvbV-4chERuVrSZlf6hxHJDWUFyEvt9umRvBbJnlfn3r4NzJ3zqg3xRGxY_2pl-dGX4qMOuS_oRW8mC_n3BgzPw4p0rFfrFxQWeDNTifz2Xmu_JKVT535webauLCKQq_i_yDJQVQd_xmOKwLcJ92e_awGlSQin7XOSBLHB5N5R680--i7r4K7ELbwpKBZtoCYTP4B) | [<img src="docs/readme/cga-circles.png" alt="CGA(2): the circle through three points, a line through two others, and their meet, a point pair." width="260">](https://eharquin.github.io/gamut/#scene=1.deflate-raw.801a41e2aeacb271ba970e77d7bd4509fcd39bade5472e8ad135b6f8edf9c86b.7Vptb9s2EP4rh1sQdAYdxM5bKyAf3CQoggZosBTdhqVZafEss6FIgaTsvMD_fSAl26mTOF3nD0uqb9TxdM-9PDoeQN0iVxn1Lcfkdro8FpigsdlGXiovR5R6YzfSjCPD1OgRaS-N_kTWSaMx6TAUNJBaLkoLbnlOnqwLtoXMSVd73cmEIS8K4pbrlMKu9JS3O2HVrwHPhrwgTHBgTd6uRA4Z9o0VZD9JJ_uKMBlw5Si4pYw99pQH13WpFENheZbxqORtSQylIK5OjdT-ULpC8WtMsLKLDBXvk8IEp8ueTofGYoK89GYuzBSdmdIGn2eqh9L5EMa9jQ9aXc88jJIzeXNfbTEWU_BU-uu7esZK0p7HBE-1q6CKEM-i2Uror4MaCuODyMpchlpGcSyIkrpaPGS99sV5ay5pasoZJQVOpb9L4Yd3YUd3XZvUbkSE1GhNqY_FR200IcOBVGqGEx4-3I_7e6P7D25OGDolBdljfcD1iLsfi93Van1VUnv7gWRUBN_8uRleudkQ_MUSvNvwu-H3C-b3VsPvht8vmN_bDb8bfr9gfu80_P5uftdmG4L_vwieWSL9OMN3G4Y3HfxZE3x5B99r-N3w-wXz-3XD72ZCed4EtyQe5_ebn5vfzR3P8-f3Iw18wnBglIjXnX99Dg82535-Ibob6IkJ0hXPC0XtNOPddiptGmrFUGpPtrBUFSneiX4jeexStt0V996eg9afXXAplshbo6ZfT_SmvnhleCl1eOZam9oFhjqEoORN7VL1WmFcvOqdpqaSummifoGDKibgWkAk4Lk-1nDwrgccYmFBOuBQhcCimul_pdQ74Jag1fpqpCbRasFY-iGsnZ-PSWS0loAfWqLKhoNMjgj8kKDKYdg0ZTYMoryy6sdmqlxZ0n-fn0s98Ndr8cXg3OJri9akjlfb1xvwcUhgKbPkXEAurBFl6hmMrfSeNHxZ_8Kg1YqVcCGaVisaTSKWpVEQgxnA6bveBk7Yknp05_WgqyIi_nA9erBfJeFVu8tg89flyFsrRH47Q-4w6D4BvL1C4APYh1ddBu3OE6A7KwR9D_vQgwt4CxdwsBx2d4Wwh_PybjFodzd2noh5b4XgRzPwLQZPJfv1CoFPYB8O4QKO4AK01IPlyG9W2N4-zhtObDHTNpITeZB61uIKLm2y3K3O5gozcgr78B7W4QQnn8PQobOSZzQ7CLYY5uS54D7-6CPIpVYW9Wn9eHf-Vy33TrsNqQl1ebTNagHrMG-VG8jQSx-P13vHB07CUUvj6i-ieqy7RX4l3UkYrtzCvCQolTlXp4qnYfjZZphZLsqYzUXdzEqxIFIP2awOqLOUB1GHoRuaca8orLmSOfckfiMnRTkfqkKYIRgls2GYXkZclfSt0cm8pkc6DLFiChaCLYz1cayikKQ_MNlk9frPuK5548emPfuziitkeGNMjsledzK3c2LSy2C99m0kXRnoRXbZTDGZ_AM) |
| Reflections and rotations | Euler's line | Circles and lines |

Each picture opens its graph in GAMUT. The library holds these and the other
examples of each algebra.

## What you can do

- **Write** expressions with products, duality, grades, exponentials, lists,
  ranges, functions `f(x) = …`, `map` and `iterate`
  ([language](docs/specifications/language.md)).
- **See** each value drawn and described, and drag points, vectors, lines and
  circles with the pointer or the keyboard.
- **Animate** a construction with sliders and playback.
- **Organize** rows in folders and notes, and graphs in a local library.
- **Share** a graph as a link or a GitHub gist, and embed it in a
  presentation ([embedding](docs/embedding.md)).
- **Trust** the results: each algebra follows a written convention, checked
  against an independent implementation
  ([VGA](docs/specifications/vga-conventions.md),
  [PGA](docs/specifications/pga-conventions.md),
  [CGA](docs/specifications/cga-conventions.md)).

## Try it

Open **[eharquin.github.io/gamut](https://eharquin.github.io/gamut/)**:
nothing to install. To run it locally:

```sh
git clone https://github.com/eharquin/gamut.git
cd gamut && npm ci && npm run dev
```

Requirements, verification and the production preview are in the
[contribution guide](CONTRIBUTING.md#development-setup).

## Status

Release `0.7.0`, a release candidate in acceptance
([#494](https://github.com/eharquin/gamut/issues/494)), adds conformal
geometric algebra CGA(2) ([release notes](docs/releases/0.7.0.md)). Every
release is described in the [changelog](CHANGELOG.md) and in
[`docs/releases/`](docs/releases/), and planned work in the
[roadmap](ROADMAP.md).

## Documentation

- [Expression language](docs/specifications/language.md),
  [document format](docs/specifications/document-format.md),
  [limits](docs/specifications/limits-and-constants.md)
- Conventions: [VGA](docs/specifications/vga-conventions.md),
  [PGA](docs/specifications/pga-conventions.md),
  [CGA](docs/specifications/cga-conventions.md)
- [Embedding a scene in a presentation](docs/embedding.md)
- [Design requirements](docs/design-requirements.md),
  [application architecture](docs/architecture/application-architecture.md),
  [technology decisions](docs/architecture/technology-decisions.md),
  [performance baseline](docs/architecture/performance-baseline.md)
- [Project workflow](docs/project-workflow.md),
  [JOSS readiness](docs/publication/joss-readiness.md),
  [GitHub Project](https://github.com/users/eharquin/projects/3)

## About the name

*Gamut* comes from Medieval Latin *gamma ut*, the lowest note of the medieval
musical system, and came to mean the full range of something. GAMUT aims to
reveal the full range of geometric objects that multivectors encode
([Oxford Learner's Dictionaries](https://www.oxfordlearnersdictionaries.com/definition/english/the-gamut)).

## Contributing and citation

GAMUT is open-source software under the [MIT License](LICENSE). Read the
[contribution guide](CONTRIBUTING.md) before proposing substantial work. If
you use GAMUT in research, cite it with [`CITATION.cff`](CITATION.cff); since
`0.2.0` it carries the GAMUT name and repository, while `0.1.0` remains
citable under its historical MultiVector name.
