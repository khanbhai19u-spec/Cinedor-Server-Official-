/**
 * Cinedor API — a separate system (not part of the Cinedor app).
 *
 * One Cloudflare Worker that is everything at once:
 *   /                 website + documentation
 *   /panel            owner panel: make keys, turn them off, see use, test videos
 *   /player           test player (needs a key) + TMDB iframe maker
 *   /app/..., /dl/... app updates, APK downloads, settings copy, TV lists (no key)
 *   /download         public download page
 *   /embed/...        TMDB id player for an iframe: /embed/movie/550, /embed/tv/1399/1/1
 *   /v1/...           the API (needs a key)
 *
 * Content comes from three sources, merged into one answer:
 *   s1 = MovieBox (direct)        s2 = MovieLinkBD (through your Server 2 worker)
 *   s3 = MovieNestBD (catalog + the site's own player; its files stay behind the site's download page)
 *
 * Setup (see README.md): Cloudflare → Workers → Create → paste this file → Deploy, then
 *   Settings → Bindings → D1 database, name it  DB
 *   Settings → Variables → Secret  ADMIN_PASSWORD  (your panel password)
 *   (optional) Variable SERVER2_URL, TV_PLAYLISTS, TMDB_KEY
 */

const VERSION = "1.0";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MB_HOSTS = ["https://h5-api.aoneroom.com", "https://moviebox01.com", "https://movie-box.co", "https://themoviebox.xyz"];
const MB_REFERER = "https://movie-box.co/";
const DEFAULT_SERVER2 = "https://cinedor-server2.khanbhai19u.workers.dev";
const NEST_HOSTS = ["https://movienestbd.best", "https://movienestbd.com", "https://movienestbd.cv", "https://movienestbd.click", "https://movienestbd.xyz"];
/** Built-in Live TV lists (main, bdxi, more), gzip+base64. The owner panel can replace each one. */
const TV_BUILTIN_GZ = "H4sIAFLYD2sC/+V9iXbjOJLgr3Br38xWzTQp3kf2q9cj2/KRtmWXJNtZ3t6nB5KQRItX8pAt75v+9gVAUqQkHpBTWZW9XV1dFgEQgQgEIgKBCPD//uQBx//pE/PT/xx8mdxKD3/38Y+r4fknVmCS1Zx17F///lPfB74NJo+caf/X+OzvP/0lK2Amj8zPmsiHv/zdXyRJGH/q9UAYcr4FIsi5zgr2LOlxbXuP6y/6KDQHD8ato78N1/r69mzAX1ydPaij+ftv6nDSn9uDAMDzd/PcEH9/ert6ntzxDzx8HwpX77fr2cq6eLx9Hnw+nQzOn+DjULqf3Hn2eQyeRgl4UgTg3C/8+8mV2ANkaMmKi5MIAq+Hh8EG0dzx96pCF6xdJ044T0r1wzGX9Q3mCHGBlzjD4ETZ4ATJ2MDqOb4N39ogTIYnwJ+7oAQxGTJZ0RZ1EYxkFUNf4cDaB7EVhJDzYdIDiW+S1scDFW/DCpKEswLvMEi3aexYW4BICfOzpP5IDIOR8shQ6Zkio9ijEzuBv8EwJ2NWSkPNjJQr0r6ToCeBEy/AcuFUWHFThrixhGQWpVwc+CDKoCCeJyCLuvIXBYeeLoDvQ3e8AZwXMOMfb/Vb2dDimtW/W0Ux0Wcnp0P4Gm8QR88MLthd+8nKlzhrEbzaizRas4iyC2gSitum1UnfMxiTebVADgU/18lWG1egqcz/ijJZ/4TS3npMj1UaBX4SVDgpL6nCxC8+3pze3U8+YfBsGsOIBXPoJ7/eBu+Oi4SAwvHMz08IuwBRZDhhBB4VoGdVZt5U+RemH4YufILmtZP0FEnjJJX5+fpycnvDuM4SMhfQWga/MKeLKPAgEp8Gx+P/MWMwA5GTv1Hl6zfONFENIFhvkOgmLw26BZQILRd7EfgppioXA89Bv2IXeMBEK+o1iJYwitEErHp2OuoPJ0EviYC1jNmVAISeF/gBl8THGgwRGuqW0FDf1s/SUA4uV+L1yWf7RH2Sw04KDJYIowpI8kwACry+DRGzT7Z2gzTJRRRmtx7E7yDe64aVxgu43oJGSnZVJgYHsyrEWisYEfxgssLQY78FxAV4r4pB/LiHTLYohfpFOUdvUMi9Jjg/mszD6Jj2e43I26mhkA0XEYRVViHPtazy56ONh1Zr5+3UUKCNLN+nIHJt+RpjfokxR0UMKWPk633sUVev5IUlFwIH/6nKhi7OugUgxpKmalhuynZ5rMnu84oXkiMDbLBXDoOXRI65SL18AWUU3RTWoEjkLZ4pD7xlHOVtmneDC1YO3DFtSVlu3G6gAHcFc1vIw/WFddTT0fx2g6mKtdtaifanrwpvnazYNGSD2axmZdTUUqyOIVJ0JeLo6YcUg2jDVSsNtsppsEUGnihkjFNFG9t9olBsl2oUDt4BCgaPtn8Sp+qfBENSej7pjFCE/IcK/lsabwFGzwSeoqkd5sEg9LSn6Lx7g7Y1oXTr/+1Rfhlcz6Qz473bph2BFxvZ21X9WRTVapNsejikpJGBF8XpKiAwF26sIJsse9ECpgvbYFaBUQrRUbK6POvGpqXnnPeRMf4C5oFp43Gjxs0L4PxsMLi8sGbUC2Bgx4MZPIPXznBZLgC4twAitLbjecHp34pTDQd8kFi0e6WIQrGM0hCgzc/e6szLq6vzx5yjNAzQODO9c4BQmozDIErKneiEyQpqTPj9eZv4t76yfH7XwU03XzRD+vBWKe9yfHbgZukxWCbVSSbPdXO7whVcBNYJWARxhjQRt6Rih61++gvzk2m/OdteT+bk7MsVc3P1OMAA8GwwPwPbhjaDtkoR/JrCOPnlE4PkOVM4Epj/ZEyEThqi5v4yZmZBVNYlC8gglmOAi6bYXjMLENcj+QwLy8XxiZ1EqnzgwayyYOnLswLtrIUbzAPUoiDBW8ZLVsiCOIZJzHpxmPMXGQCH/Z+kpoeRRPtm/Of0sj8cDm7yomn2Jy+cPg8G05P+8OKm33M8tPVHb95d3E2RCMj/TkkxF/pzNKZ5FCDDInESF25cZGjOajGo8NArN3eSRWpi/4KFdpjIcM98jR54h+sgjWLoznrABmGCVXqGUdyL4CzuLRBicQ97sHtFOfr5exqGCL0NXS/PWlhsnIDoM3CRFKojP65lsuou+juc483TbBN75aaz95HSTpj6vktfD9BVT4i/hp4U8JzlBqk9w44CorVEnUfNRakXe477KUY9vWQ44OeetUj9JebgqSkYqCnPtxEg8Nd9kCww+uNd9FEdgys3UuaPYr3x3fD3qb7Lds3sNkCMEyWIETzEP5i4eyMv1I+ocQLSA5rAiVoPN5viZrQ+UAMxUy6NqoQqHKIGs+GgHRolaJISx+LAEqkpdp5ZN5YXs6lTYGmlcRJ4bL4IeoKm8YKu86KuqAYV0luj2DCSvwQzz4SvDjL556Fl+4SDEseFUw2tnRj10eZ3LsVvFWFUfDw8dVkVDV2RJF6hwvOk6u5uQU/sRu8MwhB74+qnNavF+uCo0yobsiZqqoTW5UsIu/HdGgYN4mo34tuIXj7cMuOrSX/U//2oqBqCrPCaIKMZpprZnXFscH1R/Vk6T5eW+4E5rvF9VHGvukGOyNNIPCMBLQiGRoX51iho5ljuRnxUj/DoyPyMJ1mQREE36MTUaIeRmyeXgo/H/abFi2uOj6dgqKpBJ6aKAdDMpvSRFXt8/GRD0xRRlqkXK/VUHowgthtPHR964LhIipJBdKpQP4nEaxjndmsJnwJD5VAM+y4y/94hjMDx0JMUBekWVdVVsRY97MTCp/ElaArMKMyEwRIkSRDVr8S88qjziBBVdIWXVJlvQ7QCmmYZCh9Zhrf9cf+mf3y9KfOKLNYvxSt/FuysxHIUFDN6MJ6T0SQ/DDk6mjoy/TStbRK3gFNgR6EaN5EwD9dcutzj2EpYzMN14Xft3PatzsOX+XzWvu2r7foHip4qQnzS5YGHBLuRUlv03A0X66Tly9IMtN/oNnv/OsFo78Av40S2CIxqGu3XKl0/u1/H6pVcv/EYQdeZO0FKVETeY+mQMC00ZBvUhBWBd3zE0qOKdkPyAQmIJo9DXp1v3VvWnY1WOpd4McIsG0LmX4gFWVQEfura04WgTIGJGehvbmAtf0Ws8abIfDc31QxhQwQsZ0InXgSvHEI2SPLoG0M1KGTOyX3GqbWIn9wzOR+3+lpa8dY3eINuvAtTYB9wOeWiK4NIXUteFMvLXSeUW/rjHH+e8zOLSxFpuh0LNTF0Wx6GunC6Tvb2T5/moaS3i+DvG6m3Gy1X5ycaMz8/+E4CbeYakc4OvF+olczi89v5zeq8FsPT1E3SCG5H6DUA+mHiL61FnC4PVDXXZ6fAtdIkASQ8r249XZ8xRZs8ZK9tWblJvGTx4o4lDqbsK4wTVuCwDxoJOwSBqKTUC7GrNelNoBdObwi1bL93eTPu5fTG5xt+HCJi+slVZvQUg/g3kSdjbbPKG8e8mSxy1OLCuZOEETaxsGvV8n18ytzNmGg38znwXgIPJHUkw/VM0aCdXC9OkKwyq47DVEPPWbQjwnyaW3v5H9zrdAOWyo1ZO46SX725IGmawRY/LAH/DN2E5wWVhJAEKZJQwauEJ3DuYEmdxCyeVoH1xQ2DdfREFUl5Vh7d7DkPzzaR1R/TY5p2kDzfiLc9wF3aS9JoHKXxAp44OBQQ1psg1RZUpshgKdwtXuodgxfQR5tTNw+GrXZLY4+Qxmb2DmpHY5YQ5XWCFne9ds4UJKlv1UUHLAzS5zQD2SYUakCXa8GygtRPBIPIbhwhm4mE7CUTvyMu3DgTGy3Y49jO68BFm+V69Em8aN6A+VnW9CPgTwJKlznQNgLUAS/jRrLQUbLqs/DUrY63HzojhYM1dBu4G1dVI1c62VsPR/pv8ucORb3X7wYzyZbVV87G9UXEGvRmcQ8ACQB1prHQEkRWFoDI6oIusUA3BCgommnO9DYcF0HgZbkZdUIL1xaJGn/safPZ5d3d7fT2YXx1Sn/uR0aKybg/7i6pJ8gKhX/57GwSOWEaNYn4vBaJWl7+I4l1Np2Mru4fRn16WlVk6t64S6kqfY0lW4yWi9nXKNk1+XFM+EroKaJpGDo00E7LlgVLNIAtWtACOgSSrcvGoRkPu2rEOcRTcP/+9X1+61Goke+ZU5Fp3M9gHtQxSq6PcfWx1EfW5ZRAbJGeNZDLjApShyOiEP7bCqSswupDlN+0Ntwvr3L7txb3yyum2I4cC/fLq1ac9yHu6guM7caMxvgunDxyp/qzk43P8lipmtARtMbyuCkc3PGhLb2ii4pyiAmYAcwW+D7wToEoqBR+YWKtRwLfbPhmLRiB38ks/KNk42A4GYxGAt8Qu0QRs9SEQXUPwguyrLMx8OLUnzs+C3O6ZCunUgFsdj4vdyLV3QdtHzQC6DxyoG/juOGaKckrO+2XA9Zg3uUUAaTZ1NWMoM2Gm2XNKSz3vXyj7ZOn3dSjTnXijsLlxeVL+6HSkROazrKcm5qDiLMi+4bSO/QcquLQtDuV4VavFcEgGDoH/HUejZ0uPxm8IfacryAMkWkg+RUGbvM0TB6H/euzezet9c3gagY7O3CDD7s7NUX+gLuzHna7fyVZ+WBph+iFTm68XqD5N4OgWToWLf4k4Xh9+TC+PLm7+7hwbECg29zWKGIALp35osmlh+u2sm9raRaaMZe8FvyCZnGGjwRzNAWBl0VVlzVVV3RD0iRF6D2MHybyejmeyjz/hv7ftvL3hrDBeoFqPGg7YMeQury6uBwOnsbYjMIz0cY72S61XoIX+98uCd68YCRREz6wYGoAb001mmCyaDJ08502TXKlG5iwHldS1bUFOEBVkf6aFFWO5i7MMtEv9UzgsNBG6yL2QEQyZDMllaPQieolWquu48O4ZSu5aVPuzI6D/KbjaQG9jb+bRlFul5DkR5Jxe9YXxWtJ9tZ+QafcnDy2iEw0LYWwOZL1Ulj44kyHkilpgqWq/AwAcSZLQJvxhiwasg7kDlG4P7DdhKad5ZGsKC/QuAU28J18F7Od2bgdvIibbXY7NFTaili4+jx5dEA7lu0wdhB2/DnnkRdyEmMlkIWGlC3YwoaIcYIXMiygbJiaygKLV1lZ1Q0WqLLAGiLPy7JiqrI261YdV18jkBOqxpDCtTT++Cp1Tp5PnvvwtJ06NR1vHyVK2wl66WCteCdPnQyQZQZk4Wh1iyLPHMga0M+4qMCnly9ie+xbfd8NNzF80nld6mWvTMkr+1k+hyReb7F3XQ52J47Go+pG83pxfxZYKd6SgGj91xF0wdv3zvSe9AXSdx1T4socMq23y/zdGc3681rcquEb+12XWnuBJZKXAAEHa3nAeYc2cXoVJwU9tO50QVZ6uA1V9vykLw7SCOdU1mMpMlk1NZrgMYn5+J0Gzd2+P4anSIPn58D3gpM8qx2k+2tyU3+IA1OMfbC4WXbs2Wr7LoPhkKipnuJfvPuRLj8FL9rDYA2lu/tH+PRVPA8iM3jqz+3H3gvujiTXH3ZPwqSv9mMHNMyzyuBK+pXqL06H95+vaKZ5p+utHRuaP4AH1TjNkiGKMp5mFbejRFRrQVQ7EFFp6OqTMKVBVDsKorgZFU/fNrhO8usNTjY3wPxC7UKRNeXrtTLpsCoa+/8XukuhSvDtaxVqifz6+lpJYO69hptY2jR0A5wLKfKCgXa5PdQZO3lkb9D7LN8aCv6vcJuDoDdvLrJ6Ksv5O7hjsGtA0A92xhRzVzv2Ni+1T96o81F/XdP5qOt7oJI0+5e0bAmc6n0tH2d/tceL1btduJdw/rc3hVd1odng/Q53xeC5wSFi7ZzH4CY0+5IQhODF4WYRRGNCsJESyEIC0K8e7onEo01zaB08Uwe103/H87xEk2y3f/HP9oa15g6gD8820nUCX7koCE/2HuIPaKZmjg/t73oFUZNU31NylFahqynm2eStXYk29X60a1zuo8AE5KyeeGVrzuuLFpie3XGWVQy1YBLPfpPbmLWx882VO4rOqfjSVU6RPpF1GeavTCl8kHc44xJu7hKpWaNZi/1bRTqRe30Zg8sXpTVopanzble6QRFuPsInHBcB2nnW4DXKzj9wNf2E2eGV9uW+3h9SXWR1nbf7xSJ8uDJH7SnE6tblSNvydPuepE58vlifn6/ncsfG6/tcv9Tq8BxeMxXPYgs2WEb6G6dii5yUerzRe1qAJO6HIUtCk1lczPIGK4gsSFiRUwxO0Nn721ohWmiPmpFVXeUJr3AJqg0yD7muDWH/5k3E6N7fPIwLO6fz8iiQ2I7fTKC8Ac0Z2gFO4Sjr1ezUofXg286zt7rulkv+EkRNx2CkkkLUHoB4gLv0O6LTa+C2L+pNr92rwbGW0A1sGPi1y6GsZn6+wrbPH2igX51e09vl145NVknNgLcuiZN1ThR4fFncJ3w9C7Gee4B/TxvWAwxT03WslgWRt6ARGt+BSqPx77dnd5OP7mMaRt+lB0WNp1CD+GIwp4VypJ5GkrQcrWqS9KFQ/Vrg3Za4RKH+7yGw4EbJALhvuOEGDOXRWlVtCu/J45cHp90ybeq9PEh8X65X7myNOANG5iqP5SSDXp3QiclRU4DJiCKyZMsQePCfrOdzWsNmD5fVnIT4xMDZ8czFcxwum81VTxUEWzNMQTA1DYozRRMMSZ7ZOm8BQRYkWZE0TQSW1oOKbVmGbbESkCRWNgWDBZIqsApQTAkAXhRnWidxxti2hEkz4+cNaDj/+2VH5YP4N5Fv2bkW9nL9iLvDGmWKfevk0WgmFar8sxxECPRHpWrNqLddQwKvssWPMvVJk7WGJKqyLXY5t98pBqIWzsPVm6Fln4M43Okh4HzXc1SFaEZ6bHN+bDw9dbBLMwZ4TgKCyJk7ftWMHd8N+6N8Fsb926tJ/250dXE17L5LMQIr6L6FdQHCRV0lRJf53xcwYE2sO6D9f/44Hhv1Hwc3X+7pOSwbO+axTiS2WI6XhYzl8A/LKPyHrOOzsq6LBd/FmPEa3JGkiyQHu/mxsA/zRY4jVO/U7/mzumPGymY9NkUgVTXMPux2Gzsm7SlcHQ/Ny/Hh2ME1D20rcWMhPBwWOpNS7p0mIGrw5eCaI0aV4e46gsp2ILYjiHQnTdzc88nJAiwTp/a20BMmqzwWju+mmQHrOrfcg7y7GSZfDIlIRiIBVvRMgW92C1MDvvkVTcdiXQTtaji47XfcDbUHtwvdot9udCEU5QtkL9VnYuJbqUSZyRoctE25GN48P19c8Mh6vL74ck8d/7kNsXI1hB0H69UykiSPV3bzxAiWU7ktlGJyMj510diyPMRb4Pg7sRSoAZO3aJjWxIytvAs7tP2YC6J5Dzdqy7n8a5Vtt4D4HR2359A+n2ySKmvYtDuj8qBVmX2wqs1W3oXZvR5Jn938Sd4j2ciFg2oP3bJJ7i46EtqVIbcI3SbwnRQon7upECALdFmvZrK6g1KF5wNBVRfPdLeB7vdfvZEbZJfk26m1LBg3H+z+JdheEMHuT//t35T1/+8dVpu7WwpMy3tUfjxEP3Jzyn6Q7HcLYMX9lklNGZjq/Q1otQuysZ1tpPO6iMnac74qkksVqHWFb5wv0k83wHBhmQO6gxWR5OSm+kqMMi4UhB4pTlZTiOjhxIue6aAtRgIF1N5zu3TAwAP+7lBwWeNIQMiLnPOVfHQrWWXoO19NHWnpnuQZVFuZCViaEEYVUucl9SeKbRleibI0dZUux2sYBFWY+LHW1I2tuGCdOEp6PmqXrNIlRYp4NSfuu6esUYJrmzB6YP2Fm7omWCcViJuyhkybPTQJbBz6B8xkJfnz7k9Inpze+SRC9ybw7cDHmdInpwwq27+Wn4MpVsdsRPJeMocLZn4ML4Bpz8uda6ZpTQMf5nlzzuqNKleebiD4sMSQOFHC55Iq+iv0UDOBBs/Ja4C7J1+dwl2j57o79n1WYYVDUE1eg4NRPQ+QlkeDebjOB4MLvo3iM9TDccax7T2NE8+ZrbM4c7PI18BEn57fPYx6C7iypk6IpKMXw+mK57zQbgRHrEMCbjMLtdbYwXNAThQPRb5xNHUKT9hSePHCV18uJksavqNFuiWpLO/lm6BVkELAZJWTRE7QVE7hMQVJNsMR+89Fkmd9TYG1JPs/XTlW/6W7ROcsB8dkeMh0ee8JoiIckmdyinrfiAT8QMP5uN0BXH96AqGJ03VKOFkBHazB4ORqMD4GvDoxirhA0bEwzcKkTs2sKcX3nHLjRd4Ij8KakfdmilqK5YbXVD5sJbcNZceX75ocJiLiRpyuk13qEot6T+AFXj4AlrK3F1AOgqXQwBrIpb14ECqCRBd5G8ESAnnaTN0Hv/P71+xDv3/t+NLvX2o/9auozZ/6RfjqIidrnIz+KxerQ0b2VfdHIGuwPICUVFyhPIz7Gxj44SAQVMxwcVIIxuwLrCctd0Gyc5PE7cSOh2YgPxpCMqb4AJbSyxrs7GPQnsSZwaOMAq3sEElhxDHRzuE3WehnJ72LExLmTk6C899HgEsOI3lNZV1nvkh8nFVaFFka684RZVicDUFzprTTT0Yy1Mfc/CPnK5byyZrGqRlTHHS4y61NH37chyrr+ky20MJ4TSM3/44rCUeYSaotKlCDijgTTKDb6JcKTV0xLFVSFVUSBXmmyEJvMrCSZ/Hz7PHiPAaCcTU5v6WSn8OT0+2kwL/goqZsPXrV4SMjEJJODjQD3SDwTBjNMdXi/8rGge2OohzvvBpGZxZtygNotlhEm2+PIQRaThyXa8wWTxAkCxhtSIKKM3bJKxoS7nlewAyNaCGwYWRzNsSoR2suXq4tO8xumgEx0qg45sKfR+Gn16zDKRp5cUA8Ba5LdTq6XGfXR50LWwPN75Q6Fxq/Eh/BGYwiGP1a2m4bY+dP0jVK+2fldyyy/Ia78fXv0/H93Wgynp537zg39LqPoOfA6AaCeQrrSJc3YLIWjUr4BySj+o1kvB8Nbq8Go+nNoH/xMKAnad9K8A3hNbTMav6VWLF/Orm6o4g6GeYf3CxXLyoqyCZs7CwEXjY4ESdPFHaWQN+5WNe52Na5SN+5VNe51Na5RN+5XNe53Na53M2vMMEHpPl9gBtuzUr3vtX6Z3CfxLca3TW7eEnoJupZ/3lI2OwCRkghrrHvFBVhLvsBdxaywgloX4F2gJyubthSocJSrMFS/OfBUqDDMtf4ITmPz5A8F6r+sSAyCXM8Tx57qiHobNeZCDKosi8nkEWAe99YXmVdtkJqrXxRFVWdLX5Yklze0a433/aexiwUWV/YMvTbuqK6Y/HqvE9ijjES2QERvtoQlf7nfgK1KtrANr7B7n7wziP7y8g13dHTzdOj8IV//jxanv9mXj6+j54U37xw38E5tT1+yOBt8dX4KqvOch5Zr2+70R1lSLOkiaKl8kAXFEswDNuweIjwsxRTk2yg6ogIJm/YQs+y2GCmWOZSisFKelVwH/E6tkECpvE0nILpzJmBqdbLo/jwBVLQt6dp3HPRthVNH/nKL94LHIDqE1otfh2+pGL/cGw2s4E+m33DlInniSU9ps9rwf/dNS7GD88nDxdvgiXZK/PpMf3CL24fXmlQSNB2jmj9jS7ZlNSskpkGdFOG377Hs8keb/jbRPj8cKTB1mWkbmfNbRp3u3geKjte/PBDyl+c4iMqEqfJOMvnk8Zr/EYKS2r3dXEgsq/9wFpu8m3/gouYrKwmk0JK1++L15UHPXs9a16shs2rIprsmTibSYapWPxM1k1NlixVFgTEJzNVnFlIG5YDYDPDZRI5JnB7gii0WUDXV/hG70Vu+Vxf1R5k2uIbDHTpqz6zfEc9wmDHS2fyuDNOQ2obJ2l6ETk29gJkg90U1QT0kbo5qmMT0v2+D6nVJxn4ZjrHeWEVzyQpY3DhISdD+XsUftAumN2JrJU+unPEg3ADB/1ucNVpisT6IIoA/ow7ueg4YcMgXCIIxNPGvq3XyrL7iy3dPdHMS+eYsScqfRXZMApsLolXYjkyfLEhiI43lonjr6vjwc8MJSHTJVsUWkLu9RR0ZOrTeD13e0oQYDT4Iwx8+4DQQLaogGxRhdPErXxHfd7AwdEJBD5OISp3/6UKv40YXJ1dYlE4AepIhSSIxhY/LJlnI7BME4gmdskqmqhQpRvgPkzgOy9gPUOiifUiEwFHZEpDZNTkPaZLquvDHO8z8HZ8olnh7omdKIgctuJlDimb7MTuxfFekAbpvDewDUjnwa2gdN9scu8C1PQ8LZ0yWQmDivYuaFBVtA9B8y/iv1uTL1LEADmxFWA3ZyWoihz7bSqKyKpWn4ZAD+gSzWAQrcs4oA2gvKYVkEgPaGw50LdgOU87eOX1beAMemiTNDKDGqRIeStKEsWnkxwPuBkLlNFMpJDJSlsBUNykA/ASB+4FDOYRCBeOVUad5VVMWffPc6LZvSH/LcVndAWy5OmfBT2JIgRkBIHrlmste2z18XUbz/cn474HI8cqA1xREZOX7UpAAekkwUD/ChzWTAbfQ427fX0hsCDWPmHwCiNom+sYVjzUuDZTTjVHgNh0YAWM1SyCX1O0xtdF+C4+6ekhFY6UCW5ANru5NUyz5w0C+63Uxdljs8dxzztu4i8oIUMTR4z/SUwmt7vHE2gtsnw/SD5guNFfiCZ/QzSYEZSbrqXCdDxdwFnct4ANvXW2kSRhM1klQ2qZvLoulhXNQjILIo910gB4WAr18El/z7MAS5G5dRlEMTzF32uL1pVtLClm/p3Ja2p3TQvfYnEWLLty4KvrzJLSWrkcnk77D+PJqH9z1W9j2gREhfsn49O8YG87YAuRpav+66tlzMB8d4smqrwmSvhKZ3JpT7qcigpS6tYi9ZdxB/yTBc5x2xoBk5XtRxKBV27uJIvUxKyX32iT5TN54B0isw1RzZ31gA3CpPwQbdxDjB2T+8fjzGVUlCOT9vc0DCePvYckBqt8KC0Jk5VWxYBJ2WbEuz4zIQEAgZXek5WX7pJNEDOyeY77CU0gDJbpksNP22v7bwvbT+Jf4+RX/Il73dBV3fgHfAt/RUZ99qj/A1jur//xj4UHrF9nygyKsibKM8grsi5ASUdbZgOaCjB1OLMh5IFk27qkygqAhm3NZEXjpZkiKiYwNbMF9S1eyRDPuGX33P47TxQZR2u+XB5LTAwonK1G4oj3wiBMS7FFUypdZCuhhy9JnSarqet4+Bu503cISXDkVOjh716hPSB2QD7y2T9CD6HOkzAWmmiDyEnwRa4VOYOLsstda9e4G3MgTYIwQAqBCH8TtcdDpJAtndC29Z4icBrSfKKGVJ/xSRJkYQOs+8MNo0F/4mX3khdkJ2X/g/EaLgxv37dK5b5V+tC+dY4YJ8lg0wft4BEjvQOQkb2LRl78QXTEEh3x4+hYC5zZjdQ//W4cuEvHn987Fk5zjHdCg1ANU1TVMETjFh3fh1kLbQEvIrAA3jCIksAf41s3NvAWSLeTSiarZXB10x5dkVknWbHFgyUpm306oqKmGHoHFdtoEswhDoKpEiMvOoQIL03d4wvVqn2j5/91GHmbRHDfdUynlL//Tp6puzWdhm6fKl0+UfTz0nRbSi50M7QfM5lLOTiNbzgpHE4q+3wiw1BR45f8cLTE3A2wRxZZhMsEZJ/fKSIfe5YGkWpBPUyL62fGfXLxxRTJ1ikyvCm+dTecnAOko9dbA8qKvmE8WQcfGE7mAjt1U7PCdHkpg4vrUpZqo+dlWTwken4YvOp8XEn2emXQc0OGcRlI6ZPXips5/Pf9tYtfbVu/eIFpFcj5CtNK4LQLzWqSEAlws3TqYo7LovovHnVPctnD4ZNcvptTfHdMmPAf472ykynq5FuGhuyg+sGRim8fHv9twzsNkPrO43B2R1jUffsgi56+ZaRnhf2xO0xS8e1jJN0cPsA+2riYyAqZPG5ln5fuvbx+swobrnCBWTY6vjuqeGM7C/2//x/5daS+ga4AAA==";
const TV_LISTS = ["main", "bdxi", "more"];
const FIREBASE_PROJECT = "cinedor-60aac";
const FIREBASE_WEB_KEY = "AIzaSyCddEpMsakf5vHeLlHuJLMPUCC50uTYOpY";
const APPS = { phone: { name: "Cinedor", file: "Cinedor.apk" }, tv: { name: "Cinedor TV", file: "CinedorTV.apk" }, admin: { name: "Cinedor Admin", file: "CinedorAdmin.apk" } };
const CHUNK = 1024 * 1024; // APK pieces stored in D1 (a row can hold up to 2 MB)

/** Cinedor logo (256×256 JPEG), served at /logo.jpg and as the favicon. */
const LOGO_B64 = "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";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "X-API-Key, X-Device-Id, Content-Type, Range",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range",
};

// ------------------------------------------------------------------ helpers

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extra },
  });
}
function html(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", ...extra } });
}
function err(status, code, message) {
  return json({ ok: false, error: { code, message } }, status);
}
const today = () => new Date().toISOString().slice(0, 10);
const now = () => Date.now();

async function md5hex(s) {
  const buf = await crypto.subtle.digest("MD5", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomKey() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  const s = btoa(String.fromCharCode(...a)).replace(/[+/=]/g, "").slice(0, 24);
  return "cdk_" + s;
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ------------------------------------------------------------------ database (D1)

let schemaReady = false;
async function db(env) {
  if (!env.DB) throw new Error("D1 database not connected. Add a D1 binding named DB (see README).");
  if (!schemaReady) {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS keys (
        key TEXT PRIMARY KEY, name TEXT, note TEXT,
        created_at INTEGER, expires_at INTEGER,
        daily_limit INTEGER, used_day TEXT, used_today INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
        device TEXT, first_used_at INTEGER, last_used_at INTEGER, last_ip TEXT,
        active INTEGER DEFAULT 1, multi INTEGER DEFAULT 0)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS usage (day TEXT, key TEXT, path TEXT, n INTEGER DEFAULT 0, PRIMARY KEY (day, key, path))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS status (part TEXT PRIMARY KEY, ok INTEGER, message TEXT, ms INTEGER, checked_at INTEGER, since INTEGER)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, part TEXT, message TEXT, started_at INTEGER, ended_at INTEGER)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS releases (id INTEGER PRIMARY KEY AUTOINCREMENT, app TEXT, code INTEGER, name TEXT, notes TEXT,
        size INTEGER, chunks INTEGER, done INTEGER DEFAULT 0, public INTEGER DEFAULT 0, downloads INTEGER DEFAULT 0, created_at INTEGER)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS blobs (rid INTEGER, idx INTEGER, data BLOB, PRIMARY KEY (rid, idx))`),
    ]);
    // Older databases: add the "many devices" column if it is missing.
    try { await env.DB.prepare("ALTER TABLE keys ADD COLUMN multi INTEGER DEFAULT 0").run(); } catch (_) {}
    schemaReady = true;
  }
  return env.DB;
}

/**
 * Checks a key. A key works on ONE device only: the first X-Device-Id that uses it owns it.
 * Returns { row } or { error: Response }.
 */
async function checkKey(env, request, url, path) {
  const key = (request.headers.get("X-API-Key") || url.searchParams.get("key") || "").trim();
  if (!key) return { error: err(401, "NO_KEY", "Send your API key in the X-API-Key header (or ?key=).") };
  const d = await db(env);
  const row = await d.prepare("SELECT * FROM keys WHERE key = ?").bind(key).first();
  if (!row) return { error: err(401, "BAD_KEY", "This API key does not exist.") };
  if (!row.active) return { error: err(403, "KEY_OFF", "This API key has been turned off.") };
  if (row.expires_at && now() > row.expires_at) return { error: err(403, "KEY_EXPIRED", "This API key has expired.") };

  const device = (request.headers.get("X-Device-Id") || url.searchParams.get("device") || "").trim().slice(0, 128);
  const isProxy = path === "/v1/proxy";
  // App keys (your own app) work on any number of devices; normal keys on one device only.
  if (!isProxy && !row.multi) {
    if (!device) return { error: err(400, "NO_DEVICE", "Send a fixed device id in the X-Device-Id header (one key = one device).") };
    if (row.device && row.device !== device) {
      return { error: err(403, "KEY_IN_USE", "This key is already used on another device. One key works on one device only.") };
    }
  }

  const day = today();
  const usedToday = row.used_day === day ? row.used_today : 0;
  if (!isProxy && row.daily_limit > 0 && usedToday >= row.daily_limit) {
    return { error: err(429, "DAILY_LIMIT", `Daily limit reached (${row.daily_limit} requests). It resets at 00:00 UTC.`) };
  }
  if (!isProxy) {
    const ip = request.headers.get("CF-Connecting-IP") || "";
    await d.batch([
      d.prepare(`UPDATE keys SET used_day = ?, used_today = ?, total = total + 1, last_used_at = ?, last_ip = ?,
                 device = CASE WHEN multi = 1 THEN NULL ELSE COALESCE(device, ?) END,
                 first_used_at = COALESCE(first_used_at, ?) WHERE key = ?`)
        .bind(day, usedToday + 1, now(), ip, device || null, now(), key),
      d.prepare(`INSERT INTO usage (day, key, path, n) VALUES (?, ?, ?, 1)
                 ON CONFLICT(day, key, path) DO UPDATE SET n = n + 1`).bind(day, key, path),
    ]);
  }
  return { row: { ...row, device: row.device || device } };
}

// ------------------------------------------------------------------ source 1: MovieBox

let mbToken = "";
let mbHost = 0;
async function clientToken() {
  const ts = Math.floor(Date.now() / 1000).toString();
  return ts + "," + (await md5hex(ts.split("").reverse().join("")));
}
function grabToken(res) {
  const xu = res.headers.get("x-user");
  if (xu) { try { const t = JSON.parse(xu).token; if (t) mbToken = t; } catch (_) {} }
  const sc = res.headers.get("set-cookie") || "";
  const m = sc.match(/(?:^|;\s*|,\s*)token=([^;]+)/);
  if (m) mbToken = m[1];
}
async function mb(path, { query = {}, method = "GET", body = null, referer = MB_REFERER, bearer = false } = {}) {
  if (bearer && !mbToken) await mb("/wefeed-h5api-bff/subject/everyone-search").catch(() => {});
  let last = null;
  for (let i = 0; i < MB_HOSTS.length; i++) {
    const host = MB_HOSTS[(mbHost + i) % MB_HOSTS.length];
    const u = new URL(host + path);
    Object.entries(query).forEach(([k, v]) => { if (v !== "" && v != null) u.searchParams.set(k, String(v)); });
    const headers = {
      "User-Agent": UA, Accept: "application/json", Referer: referer, Origin: new URL(referer).origin,
      "X-Client-Info": '{"timezone":"Asia/Dhaka"}', "X-Vip-Restrict": "0", "X-No-High-Risk-Restrict": "1",
      "X-Request-Lang": "en", "X-Forwarded-For": "103.106.238.10", "X-Real-IP": "103.106.238.10",
    };
    if (mbToken) headers.Authorization = "Bearer " + mbToken; else headers["X-Client-Token"] = await clientToken();
    if (body) headers["Content-Type"] = "application/json";
    try {
      const r = await fetch(u.toString(), { method, headers, body: body ? JSON.stringify(body) : undefined });
      grabToken(r);
      const t = await r.text();
      if (!r.ok) { if (/invalid token/i.test(t)) mbToken = ""; last = new Error("Server 1 answered " + r.status); continue; }
      const j = JSON.parse(t);
      if (j.code === 0 || j.data) { mbHost = (mbHost + i) % MB_HOSTS.length; return j.data || {}; }
      last = new Error("Server 1 gave an unexpected answer");
    } catch (e) { last = e; }
  }
  throw last || new Error("Server 1 not reachable");
}
function mbItem(s) {
  if (!s || !s.subjectId) return null;
  const type = s.subjectType === 2 ? "series" : s.subjectType === 1 ? "movie" : s.subjectType === 7 ? "short" : "movie";
  return {
    id: String(s.subjectId), source: "s1", title: s.title || "", type,
    year: (s.releaseDate || "").slice(0, 4), poster: s.cover?.url || s.image?.url || "",
    rating: s.imdbRatingValue || "", genre: s.genre || "", country: s.countryName || "",
    path: s.detailPath || "",
  };
}
function mbList(data) {
  const arr = data.items || data.subjectList || data.list || data.subjects || [];
  return arr.map((x) => mbItem(x.subject || x)).filter(Boolean);
}
const S1 = {
  async search(q) { return mbList(await mb("/wefeed-h5api-bff/subject/search", { method: "POST", body: { keyword: q, page: 1, perPage: 24, subjectType: 0 }, bearer: true })); },
  async trending() { return mbList(await mb("/wefeed-h5api-bff/subject/trending", { query: { page: 0, perPage: 24 } })); },
  async detail(id, path) {
    const ref = `https://movie-box.co/movies/${(path || "movie").replace(/^\//, "")}?id=${id}`;
    const d = await mb("/wefeed-h5api-bff/detail", { query: { detailPath: path || "movie", subjectId: id }, referer: ref });
    const s = d.subject || {};
    const seasons = (d.resource?.seasons || []).map((x) => ({
      season: x.se, episodes: Array.from({ length: x.maxEp || 0 }, (_, i) => i + 1),
    })).filter((x) => x.season > 0);
    return {
      item: mbItem(s), synopsis: s.description || "", seasons,
      cast: (d.stars || []).map((c) => ({ name: c.name, role: c.character || "", photo: c.avatarUrl || "" })),
    };
  },
  async streams(id, path, season, episode) {
    const ref = `https://movie-box.co/movies/${(path || "movie").replace(/^\//, "")}?id=${id}`;
    const q = { subjectId: id, se: season || 0, ep: episode || 0, detailPath: path || "movie", streamSignType: 1 };
    const [play, dl] = await Promise.allSettled([
      mb("/wefeed-h5api-bff/subject/play", { query: q, referer: ref }),
      mb("/wefeed-h5api-bff/subject/download", { query: q, referer: ref }),
    ]);
    const out = [];
    const captions = [];
    for (const r of [play, dl]) {
      if (r.status !== "fulfilled") continue;
      for (const s of r.value.streams || r.value.downloads || []) {
        if (!s.url) continue;
        const res = String(s.resolutions || s.resolution || "").replace(/p$/i, "");
        out.push({
          source: "s1", quality: res ? res + "p" : "Auto", format: (s.format || (s.url.includes(".m3u8") ? "HLS" : "MP4")).toUpperCase(),
          audio: s.lanName || s.language || "", size: s.size ? Number(s.size) : null, url: s.url,
          headers: { "User-Agent": UA, Referer: MB_REFERER },
        });
      }
      for (const c of r.value.captions || []) {
        if (c.url) captions.push({ language: c.lan || c.lanName || "", label: c.lanName || c.lan || "", url: c.url });
      }
    }
    const seen = new Set();
    return { streams: out.filter((s) => !seen.has(s.url) && seen.add(s.url)), captions };
  },
};

// ------------------------------------------------------------------ source 2: Server 2 worker

function s2base(env) { return (env.SERVER2_URL || DEFAULT_SERVER2).split(",")[0].trim().replace(/\/$/, ""); }
async function s2(env, path) {
  const r = await fetch(s2base(env) + path, { headers: { "User-Agent": "Cinedor-API" } });
  if (!r.ok) throw new Error("Server 2 answered " + r.status);
  return r.json();
}
function s2item(o) {
  if (!o || !o.path || !o.title) return null;
  const series = !o.path.startsWith("/movie/") && (/^\/(series|drama|anime)\//.test(o.path) || /season|episode|\bS\d+|web.?series/i.test(o.title));
  return { id: o.path, source: "s2", title: o.title, type: series ? "series" : "movie", year: (o.title.match(/(19|20)\d{2}/) || [""])[0], poster: o.poster || "", path: o.path };
}
function languageOf(text) {
  const t = String(text || "").toLowerCase();
  const names = [["hindi", "Hindi"], ["bangla", "Bangla"], ["bengali", "Bangla"], ["tamil", "Tamil"], ["telugu", "Telugu"], ["malayalam", "Malayalam"], ["kannada", "Kannada"], ["urdu", "Urdu"], ["english", "English"]];
  const found = [...new Set(names.filter(([k]) => new RegExp("\\b" + k + "\\b").test(t)).map((x) => x[1]))];
  if (found.length >= 2) return found.slice(0, 3).join(" + ");
  if (found.length === 1 && found[0] !== "English") return found[0];
  if (/dual audio|multi audio/.test(t)) return "Dual Audio";
  if (/\bdub(bed)?\b/.test(t)) return "Dubbed";
  return "";
}
const S2 = {
  async home(env) { return ((await s2(env, "/home")).items || []).map(s2item).filter(Boolean); },
  async search(env, q) { return ((await s2(env, "/search?q=" + encodeURIComponent(q))).items || []).map(s2item).filter(Boolean); },
  async detail(env, path) {
    const d = await s2(env, "/detail?path=" + encodeURIComponent(path));
    const bySeason = {};
    for (const e of d.episodes || []) (bySeason[e.season || 1] ||= []).push(e.episode);
    return {
      item: { ...s2item({ path, title: d.title, poster: d.poster }), poster: d.poster || "" },
      synopsis: d.synopsis || "",
      seasons: Object.entries(bySeason).map(([s, eps]) => ({ season: Number(s), episodes: eps.sort((a, b) => a - b) })),
      episodes: d.episodes || [],
      _raw: d,
    };
  },
  async streams(env, path, season, episode) {
    let d = await s2(env, "/detail?path=" + encodeURIComponent(path));
    if (season && episode && (d.episodes || []).length) {
      const ep = d.episodes.find((e) => (e.season || 1) == season && e.episode == episode);
      if (ep && ep.path && ep.path !== path) d = await s2(env, "/detail?path=" + encodeURIComponent(ep.path));
    }
    const audio = languageOf((d.title || "") + " " + String(d.synopsis || "").slice(0, 160));
    const ref = (d.referer || "").replace(/\/$/, "") + "/";
    return {
      streams: (d.streams || []).filter((s) => s.url).map((s) => ({
        source: "s2", quality: s.quality || "Auto", format: (s.type === "hls" || /\.m3u8/.test(s.url)) ? "HLS" : "MP4",
        audio, size: null, url: s.url, headers: { "User-Agent": UA, Referer: ref },
      })),
      captions: [],
    };
  },
};

// ------------------------------------------------------------------ source 3: MovieNestBD

let nestHost = 0;
/** One page of MovieNestBD, kept 10 minutes (the site allows only a few requests at a time). */
async function nest(env, path) {
  const hosts = (env.MOVIENEST_URL ? env.MOVIENEST_URL.split(",").map((x) => x.trim().replace(/\/$/, "")) : NEST_HOSTS);
  const cache = caches.default;
  const key = new Request("https://cache.cinedor-api/nest" + path);
  const hit = await cache.match(key);
  if (hit) return { html: await hit.text(), host: hit.headers.get("x-host") || hosts[0] };
  let last = null;
  for (let i = 0; i < hosts.length; i++) {
    const host = hosts[(nestHost + i) % hosts.length];
    try {
      const r = await fetch(host + path, { headers: { "User-Agent": UA, Referer: host + "/" } });
      if (r.status === 429) { last = new Error("Server 3 busy, try again shortly"); continue; }
      if (!r.ok) { last = new Error("Server 3 answered " + r.status); if (r.status === 404) break; continue; }
      const html = await r.text();
      nestHost = (nestHost + i) % hosts.length;
      await cache.put(key, new Response(html, { headers: { "Cache-Control": "max-age=600", "x-host": host } }));
      return { html, host };
    } catch (e) { last = e; }
  }
  throw last || new Error("Server 3 not reachable");
}
const unesc = (v) => String(v || "").replace(/\\\//g, "/").replace(/&amp;/g, "&").replace(/&#43;/g, "+").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
function nestCards(html) {
  const out = [];
  const re = /<a href="\/([^"#?]+)"\s+class="movie-card[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const slug = m[1], body = m[2];
    const img = (body.match(/<img[^>]+src="([^"]+)"[^>]*alt="([^"]*)"/) || []);
    const h3 = (body.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || "";
    const year = (h3.match(/\((\d{4})\)/) || [])[1] || "";
    const title = unesc((img[2] || h3.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim());
    const series = /-s\d+$/.test(slug) || />\s*series\s*</i.test(body);
    if (!title) continue;
    out.push({ id: slug, source: "s3", title, type: series ? "series" : "movie", year, poster: img[1] && !img[1].startsWith("data:") ? img[1] : "", path: slug });
  }
  const seen = new Set();
  return out.filter((x) => !seen.has(x.id) && seen.add(x.id));
}
function nestDetailParse(html, slug) {
  const meta = (n) => unesc((html.match(new RegExp('<meta\\s+(?:name|property)="' + n + '"\\s+content="([^"]*)"')) || [])[1] || "");
  const pageTitle = unesc((html.match(/<title>([^<]*)<\/title>/) || [])[1] || "").replace(/\s*\|\s*GDRive\s*$/i, "").trim();
  const isSeries = /const isSeries\s*=\s*true/.test(html);
  const objs = (block) => {
    const list = [];
    const re = /\{\s*name:\s*"([^"]*)",\s*link:\s*"([^"]*)"(?:,\s*quality:\s*"([^"]*)")?(?:,\s*language:\s*"([^"]*)")?,\s*size:\s*"([^"]*)"\s*\}/g;
    let m;
    while ((m = re.exec(block))) list.push({ name: unesc(m[1]), link: unesc(m[2]), quality: unesc(m[3] || ""), language: unesc(m[4] || ""), size: unesc(m[5]) });
    return list;
  };
  const epBlock = (html.match(/let rawEpisodes\s*=\s*\[([\s\S]*?)\];/) || [])[1] || "";
  const linkBlock = (html.match(/const rawLinks\s*=\s*\[([\s\S]*?)\];/) || [])[1] || "";
  const episodes = objs(epBlock).map((e) => ({ ...e, episode: Number((e.name.match(/(\d+)/) || [])[1] || 0) })).filter((e) => e.link);
  const files = objs(linkBlock);
  const movieEmbed = unesc((html.match(/if \("(https?:[^"]*jiofiles[^"]*)" !== ""\)/) || [])[1] || "");
  const curSeason = Number((slug.match(/-s(\d+)$/) || [])[1] || (isSeries ? 1 : 0));
  const others = [];
  const sre = /<a href="\/([^"]+)"[^>]*>\s*<span>Season (\d+)<\/span>/g;
  let sm;
  while ((sm = sre.exec(html))) others.push({ season: Number(sm[2]), id: sm[1] });
  return {
    item: { id: slug, source: "s3", title: pageTitle || slug, type: isSeries ? "series" : "movie", year: (pageTitle.match(/\((\d{4})\)/) || [])[1] || "", poster: meta("og:image"), path: slug },
    synopsis: meta("description"),
    seasons: isSeries ? [{ season: curSeason, episodes: episodes.map((e) => e.episode).filter(Boolean) }] : [],
    other_seasons: others,
    // What the site offers to download (quality, language, size). The files themselves stay on the site.
    downloads: files.map((f) => ({ name: f.name, quality: f.quality, language: f.language, size: f.size })),
    _episodes: episodes,
    _movieEmbed: movieEmbed || (files[0] && /jiofiles|embed\./.test(files[0].link) ? files[0].link : ""),
  };
}
const S3 = {
  async home(env) { return nestCards((await nest(env, "/")).html).slice(0, 40); },
  async search(env, q) { return nestCards((await nest(env, "/search?q=" + encodeURIComponent(q))).html); },
  async detail(env, slug) {
    const d = nestDetailParse((await nest(env, "/" + slug.replace(/^\//, ""))).html, slug.replace(/^\//, ""));
    const { _episodes, _movieEmbed, ...pub } = d;
    return pub;
  },
  async streams(env, slug, season, episode) {
    const d = nestDetailParse((await nest(env, "/" + slug.replace(/^\//, ""))).html, slug.replace(/^\//, ""));
    let embed = d._movieEmbed;
    if (d._episodes.length) {
      const ep = d._episodes.find((e) => e.episode === Number(episode)) || (episode ? null : d._episodes[0]);
      embed = ep ? ep.link : "";
    }
    if (!embed) return { streams: [], captions: [] };
    const audio = d.downloads.map((x) => x.language).find(Boolean) || languageOf(d.item.title);
    return {
      streams: [{
        source: "s3", quality: "Auto", format: "EMBED", audio, size: null, url: embed, headers: {},
        note: "Player page: open it in a WebView / iframe.",
      }],
      captions: [],
    };
  },
};

// ------------------------------------------------------------------ merge both sources

function norm(t) {
  return String(t || "").toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\b(s\d{1,2}(e\d{1,3})?|season \d+|ep(isode)? ?\d+.*|complete|completed|hindi|bangla|dubbed|dual audio|web.?series|19\d{2}|20\d{2})\b/g, " ")
    .replace(/[^a-z0-9ঀ-৿]+/g, " ").trim();
}
function merge(...lists) {
  const out = [];
  const seen = new Map();
  const max = Math.max(...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) {
    for (const it of lists.map((l) => l[i])) {
      if (!it) continue;
      const k = norm(it.title) + "|" + it.type;
      if (seen.has(k)) { seen.get(k).also.push({ source: it.source, id: it.id, path: it.path }); continue; }
      const row = { ...it, also: [] };
      seen.set(k, row);
      out.push(row);
    }
  }
  return out;
}
async function settled(p) { try { return await p; } catch (_) { return []; } }

// ------------------------------------------------------------------ TMDB id → title → our servers

/** Name, year and poster for a TMDB id. Uses TMDB itself when TMDB_KEY is set, otherwise Wikidata (free, no key). */
async function tmdbInfo(env, type, id) {
  const kind = type === "tv" ? "tv" : "movie";
  const cache = caches.default;
  const ck = new Request(`https://cache.cinedor/tmdb/${kind}/${id}`);
  const hit = await cache.match(ck);
  if (hit) return hit.json();
  let info = null;
  const tk = (env.TMDB_KEY || "").trim();
  if (tk) {
    const v4 = tk.length > 60;
    const r = await fetch(`https://api.themoviedb.org/3/${kind}/${id}?language=en-US${v4 ? "" : "&api_key=" + encodeURIComponent(tk)}`,
      { headers: v4 ? { Authorization: "Bearer " + tk, Accept: "application/json" } : { Accept: "application/json" } });
    if (r.ok) {
      const d = await r.json();
      info = {
        tmdb: Number(id), type: kind, title: d.title || d.name || "", original: d.original_title || d.original_name || "",
        year: (d.release_date || d.first_air_date || "").slice(0, 4), overview: d.overview || "",
        poster: d.poster_path ? "https://image.tmdb.org/t/p/w500" + d.poster_path : "",
        seasons: (d.seasons || []).filter((x) => x.season_number > 0).map((x) => ({ season: x.season_number, episodes: x.episode_count })),
      };
    }
  }
  if (!info) {
    const prop = kind === "tv" ? "P4983" : "P4947";
    const q = `SELECT ?l ?o ?d WHERE { ?i wdt:${prop} "${id}". OPTIONAL{?i rdfs:label ?l FILTER(lang(?l)="en")} OPTIONAL{?i wdt:P1476 ?o} OPTIONAL{?i wdt:P577 ?d} } LIMIT 5`;
    const r = await fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q),
      { headers: { Accept: "application/sparql-results+json", "User-Agent": "CinedorAPI/1.0" } });
    if (r.ok) {
      const rows = (await r.json()).results?.bindings || [];
      if (rows.length) {
        const years = rows.map((x) => (x.d?.value || "").slice(0, 4)).filter(Boolean).sort();
        info = { tmdb: Number(id), type: kind, title: rows[0].l?.value || rows[0].o?.value || "", original: rows[0].o?.value || "",
          year: years[0] || "", overview: "", poster: "", seasons: [] };
      }
    }
  }
  if (!info || !info.title) return null;
  await cache.put(ck, new Response(JSON.stringify(info), { headers: { "Cache-Control": "public, max-age=86400" } }));
  return info;
}

/** Best match for a TMDB title across all three servers (same name, same kind, closest year). */
async function findByTitle(env, info) {
  const names = [...new Set([info.title, info.original].filter((t) => t && t.length >= 2))];
  const lists = await Promise.all(names.flatMap((t) => [settled(S1.search(t)), settled(S2.search(env, t)), settled(S3.search(env, t))]));
  const all = merge(...lists);
  const want = names.map(norm);
  const wantType = info.type === "tv" ? "series" : "movie";
  const score = (it) => {
    const n = norm(it.title);
    let sc = want.includes(n) ? 100 : want.some((w) => w && (n.startsWith(w + " ") || w.startsWith(n + " "))) ? 40 : 0;
    if (!sc) return 0;
    if (it.type === wantType) sc += 20; else if (it.type === "short") sc -= 30; else sc -= 15;
    if (info.year && it.year) sc += it.year === info.year ? 25 : Math.abs(Number(it.year) - Number(info.year)) <= 1 ? 10 : -20;
    return sc;
  };
  const ranked = all.map((it) => ({ it, sc: score(it) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
  return ranked.length ? ranked[0].it : null;
}

/** All play links for one title: its own server first, then the same title on the other servers. */
async function collectStreams(env, origin, key, src, id, path, title, se, ep, also = []) {
  const getStreams = (s, sid, spath) =>
    s === "s3" ? S3.streams(env, sid, se, ep) : s === "s2" ? S2.streams(env, sid, se, ep) : S1.streams(sid, spath || "", se, ep);
  const finders = { s1: (t) => S1.search(t), s2: (t) => S2.search(env, t), s3: (t) => S3.search(env, t) };
  src = ["s2", "s3"].includes(src) ? src : "s1";
  const known = Object.fromEntries(also.filter((a) => a.source !== src).map((a) => [a.source, a]));
  const main = await getStreams(src, id, path).catch(() => ({ streams: [], captions: [] }));
  const extras = await Promise.all(Object.keys(finders).filter((k) => k !== src).map(async (k) => {
    try {
      if (known[k]) return await getStreams(k, known[k].id, known[k].path);
      if (title.length < 2) return { streams: [], captions: [] };
      const m = (await finders[k](title)).find((o) => norm(o.title) === norm(title));
      return m ? await getStreams(k, m.id, m.path) : { streams: [], captions: [] };
    } catch (_) { return { streams: [], captions: [] }; }
  }));
  const all = [main, ...extras];
  const streams = all.flatMap((x) => x.streams || []).map((s) => withPlay(origin, key, s));
  return { streams, captions: all.flatMap((x) => x.captions || []), languages: [...new Set(streams.map((s) => s.audio || "Original"))] };
}
function embedUrl(origin, type, id, se, ep, key) {
  return `${origin}/embed/${type === "tv" ? `tv/${id}/${se || 1}/${ep || 1}` : `movie/${id}`}${key ? "?key=" + encodeURIComponent(key) : ""}`;
}

// ------------------------------------------------------------------ small store (D1 key → value)

async function kvGet(env, k) {
  try { return (await (await db(env)).prepare("SELECT v, at FROM kv WHERE k = ?").bind(k).first()) || null; } catch (_) { return null; }
}
async function kvSet(env, k, v) {
  await (await db(env)).prepare("INSERT INTO kv (k, v, at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, at = excluded.at").bind(k, v, now()).run();
}

// ------------------------------------------------------------------ live TV

let tvBuiltin = null;
async function tvBuiltinLists() {
  if (tvBuiltin) return tvBuiltin;
  const bin = Uint8Array.from(atob(TV_BUILTIN_GZ), (c) => c.charCodeAt(0));
  const text = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  tvBuiltin = JSON.parse(text);
  return tvBuiltin;
}
/** Each TV list: the one saved in the panel, else the built-in one. */
async function tvTexts(env) {
  const base = await tvBuiltinLists();
  const out = {};
  for (const n of TV_LISTS) {
    const saved = await kvGet(env, "tv:" + n);
    out[n] = saved && saved.v && saved.v.trim() ? saved.v : base[n] || "";
  }
  return out;
}

let tvCache = { at: 0, list: [] };
async function tvChannels(env) {
  if (now() - tvCache.at < 30 * 60 * 1000 && tvCache.list.length) return tvCache.list;
  const urls = (env.TV_PLAYLISTS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const own = await tvTexts(env);
  const lists = [...TV_LISTS.map((n) => ({ status: "fulfilled", value: own[n] || "" })),
    ...(await Promise.allSettled(urls.map((u) => fetch(u).then((r) => r.text()))))];
  const byKey = new Map();
  for (const l of lists) {
    if (l.status !== "fulfilled") continue;
    const lines = l.value.split(/\r?\n/);
    let info = null, ref = "", ua = "";
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith("#EXTINF")) {
        const attr = (n) => (line.match(new RegExp(n + '="([^"]*)"')) || [])[1] || "";
        info = { name: line.split(",").pop().trim(), logo: attr("tvg-logo"), group: attr("group-title"), id: attr("tvg-id").split("@")[0] };
        ref = ""; ua = "";
      } else if (line.startsWith("#EXTVLCOPT:http-referrer=")) ref = line.split("=").slice(1).join("=");
      else if (line.startsWith("#EXTVLCOPT:http-user-agent=")) ua = line.split("=").slice(1).join("=");
      else if (info && /^https?:\/\//.test(line)) {
        const key = (info.id || info.name).toLowerCase();
        const ch = byKey.get(key) || { name: info.name, logo: info.logo, group: info.group, links: [] };
        if (!ch.logo && info.logo) ch.logo = info.logo;
        ch.links.push({ url: line, referer: ref, userAgent: ua });
        byKey.set(key, ch);
        info = null;
      }
    }
  }
  tvCache = { at: now(), list: [...byKey.values()] };
  return tvCache.list;
}

// ------------------------------------------------------------------ proxy (plays links that need headers)

function proxyUrl(origin, key, target, referer) {
  return `${origin}/v1/proxy?key=${encodeURIComponent(key)}&u=${encodeURIComponent(target)}${referer ? "&r=" + encodeURIComponent(referer) : ""}`;
}
function withPlay(origin, key, s) {
  if (s.format === "EMBED") return { ...s, play: s.url };
  return { ...s, play: proxyUrl(origin, key, s.url, s.headers?.Referer || "") };
}
async function proxy(request, url, key) {
  const target = url.searchParams.get("u") || "";
  if (!/^https?:\/\//.test(target)) return err(400, "BAD_URL", "u= must be a video link.");
  const ref = url.searchParams.get("r") || "";
  const headers = { "User-Agent": UA };
  if (ref) headers.Referer = ref;
  const range = request.headers.get("Range");
  if (range) headers.Range = range;
  const r = await fetch(target, { headers, redirect: "follow" });
  const type = r.headers.get("content-type") || "";
  if (/mpegurl/i.test(type) || /\.m3u8(\?|$)/i.test(target)) {
    // Playlist: send every part through the proxy too.
    const base = new URL(r.url || target);
    const text = await r.text();
    const out = text.split(/\r?\n/).map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_, u) => `URI="${proxyUrl(url.origin, key, new URL(u, base).toString(), ref)}"`);
      }
      return proxyUrl(url.origin, key, new URL(t, base).toString(), ref);
    }).join("\n");
    return new Response(out, { status: r.status, headers: { "Content-Type": "application/vnd.apple.mpegurl", ...CORS } });
  }
  const h = new Headers(r.headers);
  Object.entries(CORS).forEach(([k, v]) => h.set(k, v));
  return new Response(r.body, { status: r.status, headers: h });
}

// ------------------------------------------------------------------ server status

const PARTS = {
  s1: "Cinedor Server 1",
  s2: "Cinedor Server 2",
  s3: "Cinedor Server 3",
  tv: "Live TV list",
  db: "Keys database",
};

async function timed(fn) {
  const t0 = now();
  try {
    const r = await fn();
    return { ok: r !== false, ms: now() - t0, message: "" };
  } catch (e) {
    return { ok: false, ms: now() - t0, message: String((e && e.message) || e).slice(0, 200) };
  }
}

/** Checks every part, saves the result and opens/closes incidents. */
async function runChecks(env) {
  const results = {
    s1: await timed(async () => { const r = await S1.search("avengers"); if (!r.length) throw new Error("Search gave no results"); }),
    s2: await timed(async () => { const r = await fetch(s2base(env) + "/health"); if (!r.ok) throw new Error("Answered " + r.status); }),
    s3: await timed(async () => { const r = await S3.home(env); if (!r.length) throw new Error("Home page gave no titles"); }),
    tv: await timed(async () => {
      tvCache.at = 0;
      const list = await tvChannels(env); if (!list.length) throw new Error("No channels in the lists");
    }),
    db: await timed(async () => { await env.DB.prepare("SELECT 1").first(); }),
  };
  const d = await db(env);
  const old = Object.fromEntries(((await d.prepare("SELECT * FROM status").all()).results || []).map((r) => [r.part, r]));
  const stmts = [];
  for (const [part, r] of Object.entries(results)) {
    const prev = old[part];
    const changed = !prev || !!prev.ok !== r.ok;
    const since = changed ? now() : prev.since;
    stmts.push(d.prepare(`INSERT INTO status (part, ok, message, ms, checked_at, since) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(part) DO UPDATE SET ok = excluded.ok, message = excluded.message, ms = excluded.ms, checked_at = excluded.checked_at, since = excluded.since`)
      .bind(part, r.ok ? 1 : 0, r.message, r.ms, now(), since));
    if (changed && !r.ok) stmts.push(d.prepare("INSERT INTO incidents (part, message, started_at) VALUES (?, ?, ?)").bind(part, r.message, now()));
    if (changed && r.ok && prev) stmts.push(d.prepare("UPDATE incidents SET ended_at = ? WHERE part = ? AND ended_at IS NULL").bind(now(), part));
  }
  await d.batch(stmts);
  return results;
}

/** Current status (checks again when the last check is older than 3 minutes). */
async function currentStatus(env, ctx) {
  const d = await db(env);
  let rows = (await d.prepare("SELECT * FROM status").all()).results || [];
  const newest = Math.max(0, ...rows.map((r) => r.checked_at || 0));
  if (!rows.length || now() - newest > 3 * 60 * 1000) {
    if (rows.length && ctx) ctx.waitUntil(runChecks(env).catch(() => {}));
    else { await runChecks(env); rows = (await d.prepare("SELECT * FROM status").all()).results || []; }
  }
  const incidents = (await d.prepare("SELECT * FROM incidents ORDER BY started_at DESC LIMIT 20").all()).results || [];
  const parts = Object.keys(PARTS).map((k) => {
    const r = rows.find((x) => x.part === k);
    return {
      part: k, name: PARTS[k], ok: r ? !!r.ok : null, message: r?.message || "",
      ms: r?.ms ?? null, checked_at: r?.checked_at ? new Date(r.checked_at).toISOString() : null,
      since: r?.since ? new Date(r.since).toISOString() : null,
    };
  });
  const allOk = parts.every((p) => p.ok !== false);
  return {
    ok: true, all_working: allOk,
    summary: allOk ? "All systems working" : parts.filter((p) => p.ok === false).map((p) => p.name).join(", ") + " having problems",
    parts,
    incidents: incidents.map((i) => ({
      part: i.part, name: PARTS[i.part] || i.part, message: i.message,
      started_at: new Date(i.started_at).toISOString(), ended_at: i.ended_at ? new Date(i.ended_at).toISOString() : null,
    })),
  };
}

function statusPage() {
  return page("Status", `
  <div class="hero" style="padding:26px 0 2px"><h1 style="font-size:28px"><span class="g">সার্ভার স্ট্যাটাস</span></h1><p class="lead">প্রতিটা সার্ভার এখন চলছে কিনা, কত দ্রুত, আর আগের সমস্যা।</p></div>
  <div class="card" id="sum"><h2>Checking…</h2></div>
  <div class="card"><h2>Parts</h2><div id="parts" class="muted">Loading…</div></div>
  <div class="card"><h2>Recent problems</h2><div id="inc" class="muted">Loading…</div></div>
  <p class="muted">কয়েক মিনিট পর পর নিজে থেকে চেক হয়। এই পাতা প্রতি মিনিটে নিজে আপডেট হয়।</p>
  <script>
  function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
  function ago(t){if(!t)return"—";const m=Math.round((Date.now()-new Date(t))/60000);return m<1?"just now":m<60?m+" min ago":Math.round(m/60)+" h ago"}
  async function load(){try{const j=await fetch("/v1/status").then(r=>r.json());
    document.getElementById("sum").innerHTML='<h2>'+(j.all_working?'<span class="pill on">ALL WORKING</span>':'<span class="pill off">PROBLEM</span>')+' '+esc(j.summary)+'</h2>';
    document.getElementById("parts").innerHTML='<table>'+j.parts.map(p=>'<tr><td><b>'+esc(p.name)+'</b><div class="muted">'+(p.ok===false?esc(p.message):"")+'</div></td><td>'+(p.ok===null?'<span class="pill new">…</span>':p.ok?'<span class="pill on">WORKING</span>':'<span class="pill off">DOWN</span>')+'</td><td class="muted">'+(p.ms!=null?p.ms+" ms":"")+'<br>'+(p.ok===false?"since "+ago(p.since):"checked "+ago(p.checked_at))+'</td></tr>').join("")+'</table>';
    document.getElementById("inc").innerHTML=j.incidents.length?'<table>'+j.incidents.map(i=>'<tr><td><b>'+esc(i.name)+'</b><div class="muted">'+esc(i.message)+'</div></td><td class="muted">'+new Date(i.started_at).toLocaleString()+'<br>'+(i.ended_at?"fixed "+new Date(i.ended_at).toLocaleString():'<span class="bad">still happening</span>')+'</td></tr>').join("")+'</table>':"No problems recorded.";
  }catch(e){document.getElementById("sum").innerHTML="<h2>Status not available</h2>"}}
  load();setInterval(load,60000);
  </script>`, "/status");
}

// ------------------------------------------------------------------ API routes

async function api(request, env, url, ctx) {
  const path = url.pathname;
  if (path === "/v1/status") return json({ name: "Cinedor API", version: VERSION, time: new Date().toISOString(), ...(await currentStatus(env, ctx)) });
  const chk = await checkKey(env, request, url, path);
  if (chk.error) return chk.error;
  const key = chk.row.key;
  const p = url.searchParams;
  const origin = url.origin;

  if (path === "/v1/proxy") return proxy(request, url, key);

  if (path === "/v1/me") {
    const r = chk.row;
    return json({ ok: true, key: { name: r.name, expires_at: r.expires_at ? new Date(r.expires_at).toISOString() : null, daily_limit: r.daily_limit, used_today: r.used_day === today() ? r.used_today + 1 : 1, total: r.total + 1 } });
  }
  if (path === "/v1/home") {
    const [a, b, c] = await Promise.all([settled(S1.trending()), settled(S2.home(env)), settled(S3.home(env))]);
    return json({ ok: true, trending: a, latest: b, nest: c, all: merge(a, b, c) });
  }
  if (path === "/v1/search") {
    const q = (p.get("q") || "").trim();
    if (q.length < 2) return err(400, "BAD_QUERY", "q= needs at least 2 letters.");
    const [a, b, c] = await Promise.all([settled(S1.search(q)), settled(S2.search(env, q)), settled(S3.search(env, q))]);
    return json({ ok: true, query: q, results: merge(a, b, c) });
  }
  if (path === "/v1/detail") {
    const source = p.get("source"), id = p.get("id") || "";
    if (!id) return err(400, "BAD_ID", "id= is required (from search/home).");
    const d = source === "s3" ? await S3.detail(env, id) : source === "s2" ? await S2.detail(env, id) : await S1.detail(id, p.get("path") || "");
    delete d._raw;
    return json({ ok: true, source: ["s2", "s3"].includes(source) ? source : "s1", ...d });
  }
  if (path === "/v1/streams") {
    const id = p.get("id") || "";
    const se = Number(p.get("season") || 0), ep = Number(p.get("episode") || 0);
    if (!id) return err(400, "BAD_ID", "id= is required.");
    // Both systems together: the site's own player (EMBED, from s3) and direct video links (s1, s2).
    return json({ ok: true, ...(await collectStreams(env, origin, key, p.get("source"), id, p.get("path") || "", p.get("title") || "", se, ep)) });
  }
  if (path === "/v1/tmdb") {
    const id = (p.get("id") || p.get("tmdb") || "").replace(/\D/g, "");
    const type = p.get("type") === "tv" ? "tv" : "movie";
    const se = Number(p.get("season") || (type === "tv" ? 1 : 0)), ep = Number(p.get("episode") || (type === "tv" ? 1 : 0));
    if (!id) return err(400, "BAD_ID", "id= (TMDB id) is required, e.g. /v1/tmdb?id=550&type=movie");
    const info = await tmdbInfo(env, type, id);
    if (!info) return err(404, "TMDB_NOT_FOUND", "This TMDB id was not found. Check the id and the type (movie / tv).");
    const match = await findByTitle(env, info);
    const embed = embedUrl(origin, type, id, se, ep, key);
    const out = { ok: true, tmdb: info, match, embed, iframe: `<iframe src="${embed}" width="100%" height="100%" frameborder="0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>` };
    if (!match) return json({ ...out, streams: [], captions: [], note: "Not on our servers yet." });
    if (p.get("streams") === "0") return json(out);
    return json({ ...out, ...(await collectStreams(env, origin, key, match.source, match.id, match.path || "", match.title, se, ep, match.also || [])) });
  }
  if (path === "/v1/tv") {
    const list = await tvChannels(env);
    const q = (p.get("q") || "").toLowerCase();
    const items = (q ? list.filter((c) => c.name.toLowerCase().includes(q)) : list).map((c) => ({
      ...c, links: c.links.map((l) => ({ ...l, play: proxyUrl(origin, key, l.url, l.referer) })),
    }));
    return json({ ok: true, count: items.length, channels: items });
  }
  if (path === "/v1/check") {
    const target = p.get("url") || "";
    if (!/^https?:\/\//.test(target)) return err(400, "BAD_URL", "url= is required.");
    const t0 = now();
    try {
      const r = await fetch(target, { headers: { "User-Agent": UA, Range: "bytes=0-1", ...(p.get("referer") ? { Referer: p.get("referer") } : {}) } });
      return json({ ok: true, working: r.status < 400, status: r.status, type: r.headers.get("content-type"), ms: now() - t0 });
    } catch (e) {
      return json({ ok: true, working: false, status: 0, error: String(e.message || e), ms: now() - t0 });
    }
  }
  return err(404, "NOT_FOUND", "Unknown endpoint. See the documentation at /.");
}

// ------------------------------------------------------------------ apps: updates, APK downloads, config, TV lists (no key needed)

function relOut(origin, r) {
  const app = APPS[r.app] || APPS.phone;
  const apkUrl = `${origin}/dl/${r.app}/${r.id}.apk`;
  return {
    id: r.id, app: r.app, versionCode: r.code, versionName: r.name || `Build ${r.code}`, notes: r.notes || "",
    size: r.size, downloads: r.downloads || 0, public: !!r.public, publishedAt: new Date(r.created_at).toISOString(), apkUrl,
    // Same shape as GitHub's "latest release", so old update code can read it as-is.
    tag_name: `v${r.code}`, name: r.name || `Build ${r.code}`, body: r.notes || "", prerelease: !r.public,
    assets: [{ name: app.file, size: r.size, download_count: r.downloads || 0, browser_download_url: apkUrl }],
  };
}
async function latestRelease(env, app, test) {
  return (await db(env)).prepare(`SELECT * FROM releases WHERE app = ? AND done = 1 ${test ? "" : "AND public = 1"} ORDER BY code DESC, id DESC LIMIT 1`).bind(app).first();
}

/** Admin settings (Firestore config/app), cached for a minute so thousands of phones cost Firebase almost nothing. */
async function appConfig(env) {
  const cache = caches.default;
  const ck = new Request("https://cache.cinedor/app-config");
  const hit = await cache.match(ck);
  if (hit) return { json: await hit.text(), from: "cache" };
  let json = null;
  try {
    const proj = env.FIREBASE_PROJECT || FIREBASE_PROJECT, key = env.FIREBASE_KEY || FIREBASE_WEB_KEY;
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${proj}/databases/(default)/documents/config/app?key=${key}`);
    if (r.ok) {
      const v = (await r.json()).fields?.json?.stringValue || "";
      if (v && JSON.parse(v)) json = v;
    }
  } catch (_) {}
  if (json) {
    const old = await kvGet(env, "config");
    if (!old || old.v !== json) await kvSet(env, "config", json).catch(() => {});
    await cache.put(ck, new Response(json, { headers: { "Cache-Control": "public, max-age=60" } }));
    return { json, from: "firebase" };
  }
  const saved = await kvGet(env, "config");
  return saved ? { json: saved.v, from: "saved" } : null;
}

/** Streams an APK that was uploaded in pieces. */
async function serveApk(env, ctx, r) {
  const d = await db(env);
  let i = 0;
  const body = new ReadableStream({
    async pull(ctrl) {
      if (i >= r.chunks) { ctrl.close(); return; }
      const row = await d.prepare("SELECT data FROM blobs WHERE rid = ? AND idx = ?").bind(r.id, i++).first();
      if (!row) { ctrl.error(new Error("missing piece")); return; }
      ctrl.enqueue(new Uint8Array(row.data));
    },
  });
  ctx.waitUntil(d.prepare("UPDATE releases SET downloads = downloads + 1 WHERE id = ?").bind(r.id).run().catch(() => {}));
  const file = (APPS[r.app] || APPS.phone).file;
  return new Response(body, { headers: { ...CORS, "Content-Type": "application/vnd.android.package-archive", "Content-Length": String(r.size),
    "Content-Disposition": `attachment; filename="${file}"`, "Cache-Control": "no-store" } });
}

async function appRoutes(request, env, url, ctx) {
  const path = url.pathname, p = url.searchParams, origin = url.origin;
  const app = APPS[p.get("app")] ? p.get("app") : "phone";
  const test = p.get("test") === "1";
  if (path === "/app/latest") {
    const r = await latestRelease(env, app, test);
    if (!r) return err(404, "NO_RELEASE", "No release uploaded yet for this app.");
    return json({ ok: true, ...relOut(origin, r) }, 200, { "Cache-Control": "public, max-age=60" });
  }
  if (path === "/app/releases") {
    const rows = (await (await db(env)).prepare(`SELECT * FROM releases WHERE done = 1 AND app = ? ${test ? "" : "AND public = 1"} ORDER BY code DESC, id DESC LIMIT 100`).bind(app).all()).results || [];
    return json({ ok: true, app, total_downloads: rows.reduce((a, r) => a + (r.downloads || 0), 0), releases: rows.map((r) => relOut(origin, r)) });
  }
  if (path === "/app/config") {
    const c = await appConfig(env);
    if (!c) return err(503, "NO_CONFIG", "Settings are not available right now.");
    return new Response(c.json, { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "X-Config-From": c.from, "Cache-Control": "public, max-age=60" } });
  }
  if (path === "/app/tv.m3u") {
    const t = await tvTexts(env);
    const which = p.get("list");
    const text = TV_LISTS.includes(which) ? t[which] : TV_LISTS.map((n) => t[n].replace(/^#EXTM3U[^\n]*\n?/, "")).join("\n");
    return new Response(text.startsWith("#EXTM3U") ? text : "#EXTM3U\n" + text, { headers: { ...CORS, "Content-Type": "audio/x-mpegurl; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  }
  const m = path.match(/^\/dl\/(phone|tv|admin)\/(latest|\d+)\.apk$/);
  if (m) {
    const d = await db(env);
    const r = m[2] === "latest" ? await latestRelease(env, m[1], test)
      : await d.prepare("SELECT * FROM releases WHERE id = ? AND app = ? AND done = 1").bind(Number(m[2]), m[1]).first();
    if (!r) return err(404, "NO_RELEASE", "This APK was not found.");
    return serveApk(env, ctx, r);
  }
  return err(404, "NOT_FOUND", "Not found.");
}

/** Owner-only: upload an APK in 1 MB pieces (/panel/rel/start → /panel/rel/chunk → /panel/rel/finish). */
async function releaseUpload(request, env, url) {
  const d = await db(env);
  const p = url.searchParams;
  if (url.pathname === "/panel/rel/start") {
    const b = await request.json();
    const app = APPS[b.app] ? b.app : "phone";
    const code = Math.max(1, Number(b.code) || 0), size = Number(b.size) || 0;
    if (!size || size > 300 * 1024 * 1024) return err(400, "BAD_SIZE", "APK size is wrong.");
    const r = await d.prepare("INSERT INTO releases (app, code, name, notes, size, chunks, done, public, downloads, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0, ?) RETURNING id")
      .bind(app, code, String(b.name || "").slice(0, 60), String(b.notes || "").slice(0, 4000), size, Math.ceil(size / CHUNK), b.public ? 1 : 0, now()).first();
    return json({ ok: true, id: r.id, chunk: CHUNK });
  }
  const id = Number(p.get("id"));
  const r = await d.prepare("SELECT * FROM releases WHERE id = ?").bind(id).first();
  if (!r) return err(404, "NO_RELEASE", "Upload not found.");
  if (url.pathname === "/panel/rel/chunk") {
    const i = Number(p.get("i"));
    const buf = await request.arrayBuffer();
    if (!(i >= 0 && i < r.chunks) || buf.byteLength > CHUNK) return err(400, "BAD_PIECE", "Wrong piece.");
    await d.prepare("INSERT OR REPLACE INTO blobs (rid, idx, data) VALUES (?, ?, ?)").bind(id, i, buf).run();
    return json({ ok: true });
  }
  if (url.pathname === "/panel/rel/finish") {
    const n = (await d.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)),0) AS b FROM blobs WHERE rid = ?").bind(id).first());
    if (n.n !== r.chunks || n.b !== r.size) return err(400, "INCOMPLETE", `Upload incomplete (${n.n}/${r.chunks} pieces).`);
    await d.prepare("UPDATE releases SET done = 1 WHERE id = ?").bind(id).run();
    return json({ ok: true, ...relOut(url.origin, { ...r, done: 1 }) });
  }
  return err(404, "NOT_FOUND", "Not found.");
}

// ------------------------------------------------------------------ owner panel

async function sessionOk(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const c = request.headers.get("Cookie") || "";
  const m = c.match(/cdapi=([a-f0-9]+)\.(\d+)/);
  if (!m || now() > Number(m[2])) return false;
  return m[1] === (await hmac(env.ADMIN_PASSWORD, "panel." + m[2]));
}
async function panel(request, env, url) {
  if (url.pathname === "/panel/login" && request.method === "POST") {
    const f = await request.formData();
    if (!env.ADMIN_PASSWORD || f.get("password") !== env.ADMIN_PASSWORD) return html(page("Login", loginForm("Wrong password.")), 401);
    const exp = now() + 7 * 24 * 3600 * 1000;
    const tok = await hmac(env.ADMIN_PASSWORD, "panel." + exp);
    return new Response(null, { status: 302, headers: { Location: "/panel", "Set-Cookie": `cdapi=${tok}.${exp}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800` } });
  }
  if (url.pathname === "/panel/logout") {
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": "cdapi=; Path=/; Max-Age=0" } });
  }
  if (!(await sessionOk(request, env))) {
    if (!env.ADMIN_PASSWORD) return html(page("Setup needed", `<div class="card"><h2>Set a panel password first</h2><p>Cloudflare → this worker → Settings → Variables and Secrets → add a <b>Secret</b> named <code>ADMIN_PASSWORD</code>.</p></div>`));
    return html(page("Login", loginForm("")));
  }
  if (url.pathname.startsWith("/panel/rel/") && request.method === "POST") return releaseUpload(request, env, url);
  const d = await db(env);
  if (request.method === "POST") {
    const f = await request.formData();
    const act = f.get("action");
    const key = f.get("key");
    const rid = Number(f.get("rid") || 0);
    if (act === "rel_public") await d.prepare("UPDATE releases SET public = 1 - public WHERE id = ?").bind(rid).run();
    else if (act === "rel_delete") await d.batch([d.prepare("DELETE FROM blobs WHERE rid = ?").bind(rid), d.prepare("DELETE FROM releases WHERE id = ?").bind(rid)]);
    else if (act === "rel_notes") await d.prepare("UPDATE releases SET notes = ? WHERE id = ?").bind(String(f.get("notes") || "").slice(0, 4000), rid).run();
    else if (act === "tv_save" && TV_LISTS.includes(f.get("list"))) { await kvSet(env, "tv:" + f.get("list"), String(f.get("text") || "")); tvCache.at = 0; }
    if (String(act).startsWith("rel_") || act === "tv_save") return new Response(null, { status: 303, headers: { Location: "/panel#apps" } });
    if (act === "create") {
      const count = Math.min(50, Math.max(1, Number(f.get("count") || 1)));
      const days = Number(f.get("days") || 0);
      const limit = Number(f.get("limit") || 0);
      const name = String(f.get("name") || "Key").slice(0, 60);
      const stmts = [];
      for (let i = 0; i < count; i++) {
        stmts.push(d.prepare("INSERT INTO keys (key, name, note, created_at, expires_at, daily_limit, active, multi) VALUES (?, ?, ?, ?, ?, ?, 1, ?)")
          .bind(randomKey(), count > 1 ? `${name} #${i + 1}` : name, String(f.get("note") || "").slice(0, 200), now(), days > 0 ? now() + days * 86400000 : null, limit, f.get("multi") === "1" ? 1 : 0));
      }
      await d.batch(stmts);
    } else if (act === "off") await d.prepare("UPDATE keys SET active = 0 WHERE key = ?").bind(key).run();
    else if (act === "on") await d.prepare("UPDATE keys SET active = 1 WHERE key = ?").bind(key).run();
    else if (act === "unbind") await d.prepare("UPDATE keys SET device = NULL WHERE key = ?").bind(key).run();
    else if (act === "delete") await d.batch([d.prepare("DELETE FROM keys WHERE key = ?").bind(key), d.prepare("DELETE FROM usage WHERE key = ?").bind(key)]);
    return new Response(null, { status: 303, headers: { Location: "/panel" } });
  }
  const keys = (await d.prepare("SELECT * FROM keys ORDER BY created_at DESC LIMIT 500").all()).results || [];
  const day = today();
  const totalToday = (await d.prepare("SELECT COALESCE(SUM(n),0) AS n FROM usage WHERE day = ?").bind(day).first())?.n || 0;
  const top = (await d.prepare("SELECT path, SUM(n) AS n FROM usage WHERE day = ? GROUP BY path ORDER BY n DESC LIMIT 8").bind(day).all()).results || [];
  const active = keys.filter((k) => k.active && !(k.expires_at && now() > k.expires_at)).length;
  const fmt = (ms) => (ms ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "—");
  const rows = keys.map((k) => {
    const expired = k.expires_at && now() > k.expires_at;
    const state = !k.active ? `<span class="pill off">OFF</span>` : expired ? `<span class="pill off">EXPIRED</span>` : k.multi ? `<span class="pill on">APP KEY</span>` : k.device ? `<span class="pill on">IN USE</span>` : `<span class="pill new">NEW</span>`;
    const btn = (a, label, cls = "") => `<form method="post" style="display:inline"><input type="hidden" name="action" value="${a}"><input type="hidden" name="key" value="${esc(k.key)}"><button class="mini ${cls}" ${a === "delete" ? `onclick="return confirm('Delete this key?')"` : ""}>${label}</button></form>`;
    return `<tr>
      <td><b>${esc(k.name)}</b><div class="mono copy" onclick="navigator.clipboard.writeText('${esc(k.key)}');this.classList.add('ok')">${esc(k.key)}</div>${k.note ? `<div class="muted">${esc(k.note)}</div>` : ""}</td>
      <td>${state}</td>
      <td>${k.used_day === day ? k.used_today : 0}${k.daily_limit ? " / " + k.daily_limit : ""}<div class="muted">total ${k.total}</div></td>
      <td class="muted">${k.device ? esc(k.device.slice(0, 18)) : "—"}<br>${fmt(k.last_used_at)}</td>
      <td class="muted">${k.expires_at ? fmt(k.expires_at) : "never"}</td>
      <td class="actions">${k.active ? btn("off", "Turn off") : btn("on", "Turn on")}${k.device ? btn("unbind", "Free device") : ""}${btn("delete", "Delete", "danger")}</td>
    </tr>`;
  }).join("");
  const body = `
  <div class="top"><h1>Cinedor API · Panel</h1><a class="ghost" href="/panel/logout">Log out</a></div>
  <div class="grid4">
    <div class="stat"><span>Keys</span><b>${keys.length}</b></div>
    <div class="stat"><span>Working keys</span><b>${active}</b></div>
    <div class="stat"><span>Requests today</span><b>${totalToday}</b></div>
    <div class="stat"><span>Most used</span><b class="small">${top.map((t) => esc(t.path.replace("/v1/", "")) + " " + t.n).join(" · ") || "—"}</b></div>
  </div>
  ${await (async () => {
    try {
      const st = await currentStatus(env, null);
      return `<div class="card"><h2>${st.all_working ? '<span class="pill on">ALL WORKING</span>' : '<span class="pill off">PROBLEM</span>'} ${esc(st.summary)}</h2>
      <table>${st.parts.map((p) => `<tr><td><b>${esc(p.name)}</b><div class="muted">${p.ok === false ? esc(p.message) : ""}</div></td><td>${p.ok ? '<span class="pill on">WORKING</span>' : '<span class="pill off">DOWN</span>'}</td><td class="muted">${p.ms ?? ""} ms</td></tr>`).join("")}</table>
      <p class="muted">Recent problems: ${st.incidents.slice(0, 5).map((i) => esc(i.name) + " " + fmt(Date.parse(i.started_at)) + (i.ended_at ? " (fixed)" : " (now)")).join(" · ") || "none"} · <a href="/status">Status page</a></p></div>`;
    } catch (e) { return ""; }
  })()}
  <div class="card"><h2>Make keys</h2>
    <form method="post" class="form"><input type="hidden" name="action" value="create">
      <label>Name<input name="name" placeholder="e.g. My TV app" required></label>
      <label>How many<input name="count" type="number" min="1" max="50" value="1"></label>
      <label>Valid for (days, 0 = forever)<input name="days" type="number" min="0" value="30"></label>
      <label>Requests per day (0 = no limit)<input name="limit" type="number" min="0" value="5000"></label>
      <label class="wide">Note<input name="note" placeholder="Who it is for (optional)"></label>
      <label>App key<select name="multi"><option value="0">One device</option><option value="1">Many devices (my own app)</option></select></label>
      <button class="primary">Make keys</button>
    </form>
    <p class="muted">Each key works on ONE device: the first device that uses it owns it. Use “Free device” to move a key to a new phone. An <b>App key</b> (many devices) is for your own app: every phone with the app can use it.</p>
  </div>
  <div class="card"><h2>Keys</h2><div class="scroll"><table><tr><th>Key</th><th>State</th><th>Today</th><th>Device · last use</th><th>Expires</th><th></th></tr>${rows || `<tr><td colspan="6" class="muted">No keys yet.</td></tr>`}</table></div></div>
  ${await appsPanel(env, d, url.origin)}
  <div class="card"><h2>Test a video</h2><p class="muted">Open the test player with any key: search a title, see every link and play it.</p><a class="primary" href="/player">Open test player</a></div>`;
  return html(page("Panel", body, "/panel"));
}
/** Panel part: app updates (APK upload), download counts, Live TV lists, settings copy. */
async function appsPanel(env, d, origin) {
  const rels = (await d.prepare("SELECT * FROM releases ORDER BY created_at DESC LIMIT 60").all()).results || [];
  const mb = (n) => (n / 1048576).toFixed(1) + " MB";
  const fmt = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  const totals = Object.keys(APPS).map((a) => `<div class="stat"><span>${esc(APPS[a].name)} downloads</span><b>${rels.filter((r) => r.app === a && r.done).reduce((x, r) => x + (r.downloads || 0), 0)}</b></div>`).join("");
  const f = (a, rid, label, cls = "", confirmMsg = "") => `<form method="post" style="display:inline"><input type="hidden" name="action" value="${a}"><input type="hidden" name="rid" value="${rid}"><button class="mini ${cls}" ${confirmMsg ? `onclick="return confirm('${confirmMsg}')"` : ""}>${label}</button></form>`;
  const rows = rels.map((r) => {
    const link = `${origin}/dl/${r.app}/${r.id}.apk`;
    const state = !r.done ? '<span class="pill off">UPLOAD FAILED</span>' : r.public ? '<span class="pill on">EVERYONE</span>' : '<span class="pill new">TEST</span>';
    return `<div class="endpoint" style="margin:10px 0">
      <div class="head" style="justify-content:space-between"><b>${esc(APPS[r.app]?.name || r.app)} ${esc(r.name || "")}</b>${state}</div>
      <div class="muted">code ${r.code} · ${mb(r.size)} · ${fmt(r.created_at)} · <b style="color:#fff">${r.downloads || 0}</b> downloads</div>
      ${r.done ? `<div class="mono copy" style="margin:6px 0" onclick="navigator.clipboard.writeText('${link}');this.classList.add('ok')">${esc(link)}</div>` : ""}
      <div>${r.done ? f("rel_public", r.id, r.public ? "Make test only" : "Release to everyone", r.public ? "" : "on") : ""}${f("rel_delete", r.id, "Delete", "danger", "Delete this APK?")}</div></div>`;
  }).join("");
  const tv = await tvTexts(env);
  const tvSaved = {};
  for (const n of TV_LISTS) tvSaved[n] = await kvGet(env, "tv:" + n);
  const cfg = await kvGet(env, "config");
  return `
  <div class="card" id="apps"><div class="slabel">Apps</div><h2>App updates</h2>
    <p class="muted">Upload a new APK here. <b>Test</b> = only people with the link get it (you). <b>Everyone</b> = every phone sees "new update" (from <code>/app/latest</code>). Updates install over the old app when the APK is signed with the same key.</p>
    <div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${totals}</div>
    <div class="form" style="margin-top:14px">
      <label>App<select id="ra"><option value="phone">Cinedor (phone)</option><option value="tv">Cinedor TV</option><option value="admin">Cinedor Admin</option></select></label>
      <label>Version code<input id="rc" type="number" min="1" placeholder="59"></label>
      <label>Version name<input id="rn" placeholder="1.0.59"></label>
      <label>Who gets it<select id="rp"><option value="0">Test (only me)</option><option value="1">Everyone</option></select></label>
      <label class="wide">What's new (update note)<input id="rt" placeholder="- New: ..."></label>
      <label>APK file<input id="rf" type="file" accept=".apk"></label>
    </div>
    <p><button class="primary" type="button" id="rb" onclick="upApk()">Upload APK</button> <span id="rm" class="muted"></span></p>
    ${rows || '<p class="muted">No APK uploaded yet.</p>'}
    <p class="muted">Links for apps: <code>/app/latest?app=phone</code> · download <code>/dl/phone/latest.apk</code> · page <a href="/download">/download</a></p>
  </div>
  <div class="card"><div class="slabel">Live TV</div><h2>TV lists</h2>
    <p class="muted">Apps read these at <code>/app/tv.m3u</code> (all) or <code>/app/tv.m3u?list=main</code>. Save an empty box to go back to the built-in list.</p>
    ${TV_LISTS.map((n) => `<details><summary>${n}.m3u · ${tvSaved[n] && tvSaved[n].v ? "edited " + fmt(tvSaved[n].at) : "built-in"} · ${(tv[n].match(/#EXTINF/g) || []).length} channels</summary>
      <form method="post"><input type="hidden" name="action" value="tv_save"><input type="hidden" name="list" value="${n}">
      <textarea name="text" spellcheck="false" style="width:100%;min-height:260px;background:rgba(3,4,12,.7);color:#dbe2f5;border:1px solid var(--line);border-radius:14px;padding:12px;font:12px/1.5 ui-monospace,Menlo,monospace">${esc(tvSaved[n] && tvSaved[n].v ? tvSaved[n].v : tv[n])}</textarea>
      <p><button class="primary">Save ${n}</button></p></form></details>`).join("")}
  </div>
  <div class="card"><div class="slabel">Settings</div><h2>App settings copy</h2>
    <p class="muted">Apps can read the Admin app's settings from <code>/app/config</code>. It is taken from Firebase once a minute, so phones don't use up the Firebase limit, and a saved copy is used when Firebase is down.</p>
    <p>${cfg ? `Saved copy: <b>${fmt(cfg.at)}</b> · ${(cfg.v.length / 1024).toFixed(1)} KB` : "No copy yet — it is saved the first time an app asks."} · <a href="/app/config" target="_blank">Open</a></p>
  </div>
  <script>
  async function upApk(){const f=document.getElementById("rf").files[0],m=document.getElementById("rm"),b=document.getElementById("rb");
    const code=Number(document.getElementById("rc").value);if(!f||!code){m.textContent="Choose the APK and write the version code.";return}
    b.disabled=true;const post=(u,body,t)=>fetch(u,{method:"POST",body,headers:t?{"Content-Type":t}:{}}).then(async r=>{const j=await r.json();if(!j.ok)throw new Error(j.error?j.error.message:"Error");return j});
    try{const s=await post("/panel/rel/start",JSON.stringify({app:document.getElementById("ra").value,code,name:document.getElementById("rn").value,notes:document.getElementById("rt").value.replace(/ - /g,"\\n- "),public:document.getElementById("rp").value==="1",size:f.size}),"application/json");
      const n=Math.ceil(f.size/s.chunk);
      for(let i=0;i<n;i++){m.textContent="Uploading "+Math.round(i/n*100)+"%";let tries=0;
        while(true){try{await post("/panel/rel/chunk?id="+s.id+"&i="+i,f.slice(i*s.chunk,(i+1)*s.chunk),"application/octet-stream");break}catch(e){if(++tries>3)throw e;await new Promise(r=>setTimeout(r,1500))}}}
      await post("/panel/rel/finish?id="+s.id);m.textContent="Done ✓";location.hash="apps";location.reload()}catch(e){m.textContent="Failed: "+e.message;b.disabled=false}}
  </script>`;
}

function loginForm(msg) {
  return `<div class="card narrow"><h2>Owner login</h2>${msg ? `<p class="bad">${esc(msg)}</p>` : ""}
  <form method="post" action="/panel/login" class="form one"><label>Password<input name="password" type="password" required autofocus></label><button class="primary">Log in</button></form></div>`;
}

// ------------------------------------------------------------------ pages

const CSS = `
:root{--bg:#04050c;--line:rgba(255,255,255,.10);--line2:rgba(255,255,255,.22);--text:#f3f6ff;--muted:#9aa3bd;--dim:#66708a;--a1:#22d3ee;--a2:#8b5cf6;--a3:#e879f9;--red:#22d3ee;--green:#34d399;--amber:#fbbf24;--blue:#38bdf8;--violet:#a78bfa;--bad:#fb7185;
--grad:linear-gradient(120deg,#22d3ee,#8b5cf6 60%,#e879f9);
--solid:linear-gradient(160deg,rgba(30,34,58,.82),rgba(12,14,28,.88));
--liquid:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.04));
--rim:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -1px 0 rgba(255,255,255,.04),inset 0 0 0 1px rgba(255,255,255,.07);
--blur:blur(22px) saturate(1.8);}
*{box-sizing:border-box}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.65 Inter,system-ui,-apple-system,"Hind Siliguri","Noto Sans Bengali",Segoe UI,Roboto,sans-serif;min-height:100vh;overflow-x:hidden;-webkit-font-smoothing:antialiased}
body:before{content:"";position:fixed;inset:-20%;background:radial-gradient(520px 420px at 15% 8%,rgba(34,211,238,.38),transparent 65%),radial-gradient(560px 460px at 92% 22%,rgba(139,92,246,.42),transparent 65%),radial-gradient(520px 420px at 40% 78%,rgba(232,121,249,.22),transparent 65%),radial-gradient(460px 380px at 95% 95%,rgba(34,211,238,.20),transparent 65%);pointer-events:none;will-change:transform;z-index:0;animation:drift 22s ease-in-out infinite alternate}
@keyframes drift{0%{transform:translate3d(0,0,0) rotate(0)}100%{transform:translate3d(-3%,2%,0) rotate(6deg)}}
@media(prefers-reduced-motion:reduce){body:before{animation:none}}
main{position:relative;z-index:1;max-width:1040px;margin:0 auto;padding:0 18px 90px}
a{color:#fff}h1,h2,h3{letter-spacing:-.4px}
h2{font-size:22px;margin:0 0 6px}h3{margin:22px 0 6px;font-size:16px}p{margin:8px 0}
/* liquid glass: see-through, blurred, shiny edge */
.nav,.btn.ghost,.ghost,.toc a,.tab,.mini,.cp,.eyebrow,.banner,.navlinks a.on,.trust div{backdrop-filter:var(--blur);-webkit-backdrop-filter:var(--blur)}
/* nav */
.nav{position:sticky;top:10px;z-index:50;margin:10px 0 8px;padding:9px 10px 9px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--liquid);border:1px solid var(--line);border-radius:22px;box-shadow:var(--rim),0 12px 40px rgba(0,0,0,.45)}
.brand{display:flex;align-items:center;gap:9px;font-weight:900;font-size:16px;text-decoration:none;white-space:nowrap;flex-shrink:0}
.logo{width:32px;height:32px;border-radius:10px;object-fit:cover;background:#000;box-shadow:0 0 0 1px var(--line2),0 6px 18px rgba(139,92,246,.45)}
.navlinks{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;flex-wrap:nowrap}.navlinks::-webkit-scrollbar{display:none}
.navlinks a{font-size:12.5px;font-weight:700;text-decoration:none;padding:7px 12px;border-radius:999px;color:#cdd3e6;white-space:nowrap;border:1px solid transparent}
.navlinks a:hover,.navlinks a.on{background:linear-gradient(160deg,rgba(255,255,255,.28),rgba(255,255,255,.08));border-color:rgba(255,255,255,.25);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.4)}
/* hero */
.hero{text-align:center;padding:40px 0 10px}
.herologo{width:96px;height:96px;border-radius:28px;object-fit:cover;box-shadow:0 0 0 1px var(--line2),0 0 70px rgba(139,92,246,.55),0 0 40px rgba(34,211,238,.35),0 24px 70px rgba(0,0,0,.6)}
.eyebrow{display:inline-flex;gap:7px;align-items:center;font-size:11.5px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#d5f8ff;background:var(--liquid);border:1px solid var(--line2);box-shadow:var(--rim);padding:6px 13px;border-radius:999px;margin:18px 0 14px}
.hero h1{font-size:40px;line-height:1.1;margin:0 0 12px;font-weight:900}
.hero h1 .g{background:linear-gradient(100deg,#fff 5%,#a5f3fc 40%,#c4b5fd 70%,#f0abfc);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero .lead{color:#c7cde0;font-size:16.5px;max-width:600px;margin:0 auto}
@media(max-width:600px){.hero h1{font-size:30px}.hero{padding:28px 0 6px}}
.cta{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:22px 0 4px}
.btn{position:relative;cursor:pointer;border:0;border-radius:999px;padding:13px 22px;font-weight:800;font-size:14.5px;text-decoration:none;display:inline-flex;align-items:center;gap:8px;font-family:inherit;overflow:hidden}
.btn.primary,.primary,.m,.step .n{background:var(--grad);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -2px 6px rgba(0,0,0,.18),0 10px 30px rgba(139,92,246,.45)}
.btn.primary:after,.primary:after{content:"";position:absolute;left:8%;right:8%;top:2px;height:45%;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0));pointer-events:none}
.btn.ghost,.ghost{background:var(--liquid);color:#fff;border:1px solid var(--line2);box-shadow:var(--rim)}
.btn.lite{background:#fff;color:#000}
.trust{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:26px}
.trust div{padding:16px 12px;border-radius:20px;background:var(--liquid);border:1px solid var(--line);box-shadow:var(--rim)}
.trust b{display:block;font-size:24px;letter-spacing:-.5px;background:linear-gradient(180deg,#fff,#a5f3fc);-webkit-background-clip:text;background-clip:text;color:transparent}
.trust span{font-size:10.5px;letter-spacing:1.3px;text-transform:uppercase;color:var(--muted);font-weight:700}
@media(max-width:620px){.trust{grid-template-columns:repeat(2,1fr)}}
/* solid glass: thick frosted panels with a bright rim */
.card{backdrop-filter:blur(26px) saturate(1.6);-webkit-backdrop-filter:blur(26px) saturate(1.6)}
.card{position:relative;background:var(--solid);border:1px solid var(--line);border-radius:28px;padding:24px;margin:16px 0;box-shadow:var(--rim),0 20px 60px rgba(0,0,0,.45)}
.card:before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;background:linear-gradient(140deg,rgba(165,243,252,.55),rgba(255,255,255,.04) 35%,rgba(255,255,255,.02) 65%,rgba(196,181,253,.5));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}
.slabel{font-size:11px;letter-spacing:1.8px;text-transform:uppercase;font-weight:800;margin-bottom:8px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;display:inline-block}
.narrow{max-width:400px;margin:70px auto}
.toc{display:flex;gap:7px;flex-wrap:wrap;justify-content:center;margin:26px 0 6px}
.toc a{font-size:12.5px;text-decoration:none;padding:8px 13px;border-radius:999px;border:1px solid var(--line);background:var(--liquid);box-shadow:var(--rim);color:#e1e6f5}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media(max-width:780px){.grid3{grid-template-columns:1fr}.grid2{grid-template-columns:1fr}}
.step,.feature{padding:20px;border-radius:22px;background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border:1px solid var(--line);box-shadow:var(--rim)}
.step .n{width:36px;height:36px;border-radius:12px;display:grid;place-items:center;font-weight:900;margin-bottom:12px}
.step b{display:block;font-size:15.5px;margin-bottom:4px}
.feature .i{font-size:22px;margin-bottom:8px}.feature b{display:block;margin-bottom:3px}
/* code */
label{display:flex;flex-direction:column;gap:6px;font-size:10.5px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700}
input,select{background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:14px;color:var(--text);padding:12px 13px;font-size:15px;font-family:inherit;width:100%;box-shadow:inset 0 2px 6px rgba(0,0,0,.25)}input:focus,select:focus{outline:none;border-color:var(--a1);box-shadow:0 0 0 3px rgba(34,211,238,.18)}
code{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;background:rgba(255,255,255,.08);padding:2px 6px;border-radius:6px;color:#a5f3fc}
.codebox{position:relative;margin:12px 0}
pre{margin:0;background:rgba(3,4,12,.72);border:1px solid var(--line);border-radius:18px;padding:40px 16px 16px;overflow-x:auto;font:12.5px/1.6 ui-monospace,Menlo,monospace;color:#dbe2f5;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.cp{position:absolute;top:9px;right:9px;font-size:11px;padding:5px 11px;border-radius:999px;background:var(--liquid);color:#fff;border:1px solid var(--line2);cursor:pointer;box-shadow:var(--rim)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}.tab{font-size:12.5px;font-weight:800;padding:8px 14px;border-radius:999px;background:var(--liquid);border:1px solid var(--line);color:#dbe2f5;cursor:pointer;box-shadow:var(--rim)}.tab.on{background:var(--grad);color:#fff;border-color:transparent}
.tabpane{display:none}.tabpane.on{display:block}
/* endpoints */
.endpoint{border:1px solid var(--line);border-radius:20px;padding:16px;margin:12px 0;background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.015));box-shadow:var(--rim);scroll-margin-top:84px}
.endpoint .head{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.m{font-size:11px;font-weight:900;border-radius:7px;padding:3px 9px}.path{font:800 14px ui-monospace,Menlo,monospace}
.free{font-size:10px;font-weight:800;color:var(--green);background:rgba(52,211,153,.12);padding:3px 8px;border-radius:999px}
.params{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;font-size:13px;margin:8px 0}.params code{white-space:nowrap;align-self:start}
.try{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.try input{flex:1;min-width:180px;padding:9px 12px;font-size:12.5px}
.tbtn{background:#fff;color:#000;border:0;border-radius:999px;padding:9px 16px;font-weight:800;font-size:13px;cursor:pointer;box-shadow:0 6px 18px rgba(34,211,238,.3)}
.out{display:none;margin-top:10px;max-height:320px;overflow:auto;font-size:12px}
/* misc */
table{width:100%;border-collapse:collapse;font-size:13.5px}th{text-align:left;color:var(--muted);font-size:10.5px;text-transform:uppercase;letter-spacing:1.1px;padding:9px 8px}td{padding:11px 8px;border-top:1px solid var(--line);vertical-align:top}
td code{word-break:break-all;white-space:normal}.scroll{overflow-x:auto}.mono{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#d3d9ea;word-break:break-all}.copy{cursor:pointer}.copy.ok::after{content:" ✓";color:var(--green)}
.muted{color:var(--muted);font-size:13px}.dim{color:var(--dim)}.bad{color:var(--bad)}.good{color:var(--green)}
.pill{font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:999px;letter-spacing:.8px;white-space:nowrap}.pill.on{background:rgba(52,211,153,.14);color:var(--green)}.pill.off{background:rgba(251,113,133,.14);color:var(--bad)}.pill.new{background:rgba(255,255,255,.12)}
details{border:1px solid var(--line);border-radius:18px;padding:14px 16px;margin:9px 0;background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.015));box-shadow:var(--rim)}summary{cursor:pointer;font-weight:800}details[open] summary{margin-bottom:6px}
.banner{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:13px 18px;border-radius:18px;background:var(--liquid);border:1px solid var(--line);box-shadow:var(--rim);margin-top:22px}
.dot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:7px;background:var(--dim)}.dot.ok{background:var(--green);box-shadow:0 0 12px var(--green)}.dot.bad{background:var(--bad);box-shadow:0 0 12px var(--bad)}
.mini{background:var(--liquid);color:#fff;border:1px solid var(--line);padding:7px 13px;font-size:12px;margin:2px;border-radius:999px;cursor:pointer;box-shadow:var(--rim)}.mini.danger{color:var(--bad)}.mini.on{background:var(--grad);border-color:transparent}
.form{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:end}.form.one{grid-template-columns:1fr}.form .wide{grid-column:span 3}@media(max-width:760px){.form{grid-template-columns:1fr 1fr}.form .wide{grid-column:span 2}}
.primary{position:relative;overflow:hidden;cursor:pointer;border:0;border-radius:999px;padding:12px 20px;font-weight:800;font-size:14px;font-family:inherit}.ghost{cursor:pointer;border-radius:999px;padding:12px 20px;font-weight:800;font-size:14px;text-decoration:none;font-family:inherit;display:inline-block}
.stat{background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border:1px solid var(--line);border-radius:20px;padding:16px;box-shadow:var(--rim)}.stat span{display:block;color:var(--muted);font-size:10.5px;letter-spacing:1.3px;text-transform:uppercase;font-weight:700}.stat b{font-size:26px}.stat b.small{font-size:13px}
.results{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px}.res{cursor:pointer}.res img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:16px;background:#111;border:1px solid var(--line2);box-shadow:0 10px 30px rgba(0,0,0,.4)}.res b{display:block;font-size:12.5px;margin-top:6px;line-height:1.3}
.links{display:flex;flex-wrap:wrap;gap:8px}video{width:100%;border-radius:18px;background:#000;margin-top:12px}
.src{font-size:9.5px;font-weight:900;border-radius:5px;padding:2px 6px;margin-right:4px}.s1{background:#22d3ee22;color:#67e8f9}.s2{background:#34d39922;color:#34d399}.s3{background:#a78bfa22;color:#c4b5fd}
footer{margin-top:44px;padding-top:20px;border-top:1px solid var(--line);color:var(--dim);font-size:12.5px;text-align:center}
`;

const COPY_JS = `<script>
document.addEventListener("click",function(e){var b=e.target.closest(".cp");if(b){var pre=b.parentElement.querySelector("pre");navigator.clipboard.writeText(pre.innerText).then(function(){b.textContent="Copied ✓";setTimeout(function(){b.textContent="Copy"},1500)});return}
var t=e.target.closest(".tab");if(t){var g=t.dataset.g;document.querySelectorAll('.tab[data-g="'+g+'"]').forEach(function(x){x.classList.toggle("on",x===t)});document.querySelectorAll('.tabpane[data-g="'+g+'"]').forEach(function(x){x.classList.toggle("on",x.dataset.t===t.dataset.t)})}});
</script>`;

function nav(active) {
  const l = (href, label) => `<a href="${href}" class="${active === href ? "on" : ""}">${label}</a>`;
  return `<div class="nav"><a class="brand" href="/"><img class="logo" src="/logo.jpg" alt="Cinedor">Cinedor</a>
  <div class="navlinks">${l("/", "Docs")}${l("/download", "Download")}${l("/player", "Player")}${l("/status", "Status")}${l("/panel", "Panel")}</div></div>`;
}

function page(title, body, active = "") {
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#04050c"><title>${esc(title)} · Cinedor API</title>
<link rel="icon" href="/logo.jpg"><meta property="og:title" content="Cinedor API"><meta property="og:image" content="/logo.jpg"><meta name="description" content="Cinedor API — movies, series, live TV and streams from one key.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body><main>${nav(active)}${body}
<footer><img src="/logo.jpg" alt="" style="width:20px;height:20px;border-radius:6px;vertical-align:middle;margin-right:7px">Cinedor API ${VERSION} · © ${new Date().getFullYear()} Cinedor · <a href="/status" style="color:var(--muted)">Status</a></footer></main>${COPY_JS}</body></html>`;
}

const codebox = (code) => `<div class="codebox"><button class="cp" type="button">Copy</button><pre>${esc(code)}</pre></div>`;

function docsPage(origin) {
  const ep = (o) => `
  <div class="endpoint" id="${o.id}">
    <div class="head"><span class="m">GET</span><span class="path">${o.path}</span>${o.free ? '<span class="free">NO KEY</span>' : ""}</div>
    <p>${o.bn}</p>
    ${o.params ? `<div class="params">${o.params.map(([k, v]) => `<code>${k}</code><span class="muted">${v}</span>`).join("")}</div>` : ""}
    <div class="try"><input value="${esc(o.example)}" data-try><button class="tbtn" type="button" onclick="tryIt(this)">▶ চালিয়ে দেখুন</button></div>
    <pre class="out"></pre>
  </div>`;

  const android = `// build.gradle:  implementation("com.squareup.okhttp3:okhttp:4.12.0")
val API = "${origin}"
val KEY = "cdk_your_key"
// এই ফোনের একটা স্থায়ী id (একবার বানিয়ে সবসময় একই রাখুন)
val device = prefs.getString("dev", null)
    ?: java.util.UUID.randomUUID().toString().also { prefs.edit().putString("dev", it).apply() }

fun call(path: String): JSONObject {
    val req = Request.Builder().url(API + path)
        .header("X-API-Key", KEY).header("X-Device-Id", device).build()
    OkHttpClient().newCall(req).execute().use { return JSONObject(it.body!!.string()) }
}

val results = call("/v1/search?q=dark").getJSONArray("results")
val r = results.getJSONObject(0)
val s = call("/v1/streams?source=\${r.getString("source")}&id=\${Uri.encode(r.getString("id"))}" +
             "&path=\${Uri.encode(r.optString("path"))}&title=\${Uri.encode(r.getString("title"))}&season=1&episode=1")
val link = s.getJSONArray("streams").getJSONObject(0)
player.setMediaItem(MediaItem.fromUri(link.getString("play")))   // ExoPlayer
player.prepare(); player.play()`;
  const web = `const API = "${origin}", KEY = "cdk_your_key";
const DEVICE = localStorage.device || (localStorage.device = crypto.randomUUID());
const call = (p) => fetch(API + p, { headers: { "X-API-Key": KEY, "X-Device-Id": DEVICE } }).then(r => r.json());

const { results } = await call("/v1/search?q=dark");
const r = results[0];
const { streams } = await call(\`/v1/streams?source=\${r.source}&id=\${encodeURIComponent(r.id)}&path=\${encodeURIComponent(r.path||"")}&title=\${encodeURIComponent(r.title)}&season=1&episode=1\`);
const s = streams[0];
if (s.format === "HLS" && Hls.isSupported()) { const h = new Hls(); h.loadSource(s.play); h.attachMedia(video); }
else { video.src = s.play; }`;
  const python = `import requests
API, KEY, DEVICE = "${origin}", "cdk_your_key", "my-pc-1"
H = {"X-API-Key": KEY, "X-Device-Id": DEVICE}
item = requests.get(API+"/v1/search", params={"q":"dark"}, headers=H).json()["results"][0]
s = requests.get(API+"/v1/streams", headers=H, params={
    "source":item["source"], "id":item["id"], "path":item.get("path",""),
    "title":item["title"], "season":1, "episode":1}).json()
for link in s["streams"]:
    print(link["quality"], link["format"], link["audio"], link["play"])`;

  const body = `
  <section class="hero">
    <img class="herologo" src="/logo.jpg" alt="Cinedor">
    <div class="eyebrow">● Cinedor API ${VERSION}</div>
    <h1><span class="g">এক Key-তে Cinedor-এর<br>সব মুভি, সিরিজ ও TV</span></h1>
    <p class="lead">খোঁজা, তথ্য, সিজন-পর্ব, সব quality ও ভাষা, চালানোর লিংক আর Live TV — সব একটা API থেকে। নিজের অ্যাপ, ওয়েবসাইট বা TV-তে মিনিটেই যোগ করুন।</p>
    <div class="cta"><a class="btn primary" href="#start">শুরু করুন →</a><a class="btn ghost" href="/player">▶ টেস্ট প্লেয়ার</a></div>
    <div class="trust"><div><b>3</b><span>Servers</span></div><div><b>1080p</b><span>Quality</span></div><div><b>24/7</b><span>Live TV</span></div><div><b>5 min</b><span>Health check</span></div></div>
    <div class="banner" id="banner"><span><span class="dot"></span>সার্ভার চেক করা হচ্ছে…</span><a class="muted" href="/status">বিস্তারিত →</a></div>
  </section>

  <div class="toc"><a href="#start">শুরু</a><a href="#key">Key</a><a href="#play">চালানো</a><a href="#embed">TMDB iframe</a><a href="#endpoints">API</a><a href="#code">কোড</a><a href="#errors">Error</a><a href="#faq">প্রশ্ন</a></div>

  <section id="start" class="card">
    <div class="slabel">Get started</div><h2>৩টা ধাপে শুরু</h2>
    <div class="grid3">
      <div class="step"><div class="n">1</div><b>Key নিন</b><span class="muted">মালিকের কাছ থেকে একটা key। দেখতে: <code>cdk_…</code></span></div>
      <div class="step"><div class="n">2</div><b>Header পাঠান</b><span class="muted">প্রতি request-এ <code>X-API-Key</code> আর <code>X-Device-Id</code></span></div>
      <div class="step"><div class="n">3</div><b>খুঁজে চালান</b><span class="muted"><code>/v1/search</code> → <code>/v1/streams</code> → <code>play</code> লিংক প্লেয়ারে</span></div>
    </div>
  </section>

  <section id="key" class="card">
    <div class="slabel">Your key</div><h2>Key কীভাবে কাজ করে</h2>
    <div class="grid2">
      <div class="feature"><div class="i">🔐</div><b>এক key = এক ডিভাইস</b><span class="muted">প্রথম যে ডিভাইস key ব্যবহার করে সেটার হয়ে যায়। অন্য ডিভাইসে <code>KEY_IN_USE</code>। ফোন বদলালে মালিক "Free device" করে দেবেন।</span></div>
      <div class="feature"><div class="i">📱</div><b>App key</b><span class="muted">মালিক চাইলে এমন key বানাতে পারেন যা সব ফোনে একসাথে চলে (নিজের অ্যাপের জন্য)।</span></div>
      <div class="feature"><div class="i">⏳</div><b>মেয়াদ ও সীমা</b><span class="muted">শেষ তারিখ আর দৈনিক সীমা থাকতে পারে। <code>/v1/me</code> থেকে দেখুন। সীমা রাত ১২টা (UTC) পর রিসেট।</span></div>
      <div class="feature"><div class="i">🙈</div><b>গোপন রাখুন</b><span class="muted"><code>play</code> লিংকে key থাকে — কাউকে শেয়ার করবেন না।</span></div>
    </div>
    ${codebox(`X-API-Key: cdk_xxxxxxxxxxxxxxxxxxxxxxxx\nX-Device-Id: my-phone-1`)}
  </section>

  <section id="play" class="card">
    <div class="slabel">Playback</div><h2>ভিডিও চালানো</h2>
    <p>প্রতিটা লিংকের <code>format</code> দেখে প্লেয়ার বেছে নিন:</p>
    <table>
      <tr><th>format</th><th>কীভাবে চালাবেন</th></tr>
      <tr><td><code>HLS</code></td><td><code>play</code> লিংক ExoPlayer / VLC / hls.js-এ দিন।</td></tr>
      <tr><td><code>MP4</code></td><td><code>play</code> লিংক যেকোনো প্লেয়ার বা <code>&lt;video&gt;</code>-এ দিন।</td></tr>
      <tr><td><code>EMBED</code></td><td>এটা প্লেয়ারের পাতা। অ্যাপে <b>WebView</b>-এ, ওয়েবসাইটে <b>iframe</b>-এ <code>play</code> খুলুন।</td></tr>
    </table>
    <p class="muted">💡 <code>play</code> লিংক Cinedor-এর সার্ভার দিয়ে যায়, তাই আলাদা header লাগে না। আরো দ্রুত চালাতে চাইলে <code>url</code> + <code>headers</code> ব্যবহার করুন।</p>
    <p class="muted">💡 সিরিজে <code>season</code> ও <code>episode</code> দিন। <code>title</code> দিলে সব সার্ভারের একই মুভির লিংক একসাথে আসে — বেশি quality ও ভাষা।</p>
  </section>

  <section id="embed" class="card">
    <div class="slabel">TMDB embed</div><h2>TMDB ID দিয়ে iframe</h2>
    <p>শুধু TMDB ID বসালেই প্লেয়ার তৈরি। Cinedor নিজে নাম খুঁজে সবচেয়ে ভালো সার্ভারের ভিডিও চালায়। না চললে নিজে থেকে পরের সার্ভারে যায়।</p>
    <table>
      <tr><th>কী</th><th>লিংক</th></tr>
      <tr><td>Movie</td><td><code>/embed/movie/{tmdb_id}?key=…</code></td></tr>
      <tr><td>TV / Series</td><td><code>/embed/tv/{tmdb_id}/{season}/{episode}?key=…</code></td></tr>
    </table>
    ${codebox(`<iframe src="${origin}/embed/movie/550?key=cdk_your_key"\n  width="100%" height="100%" frameborder="0"\n  allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>`)}
    <p class="muted">💡 ভেতরে Server 1/2/3 আর quality বদলানোর বোতাম আছে। সিরিজে "পরের" বোতাম আছে, আর পর্ব শেষ হলে পরের পর্ব নিজে থেকে চালু হয়।</p>
    <p class="muted">💡 ওয়েবসাইটে অনেকে দেখবে, তাই iframe-এ <b>App key</b> (সব ডিভাইসে চলে) ব্যবহার করুন। সাধারণ key শুধু প্রথম যে দেখে তার ডিভাইসে চলবে।</p>
    <a class="btn ghost" href="/player#tmdbCard">▶ iframe বানান ও টেস্ট করুন</a>
  </section>

  <section id="endpoints" class="card">
    <div class="slabel">Reference</div><h2>সব API</h2>
    <p class="muted">নিচে key বসিয়ে প্রতিটা এখানেই চালিয়ে দেখুন।</p>
    <div class="form" style="grid-template-columns:2fr 1fr"><label>আপনার key<input id="tk" placeholder="cdk_..."></label><label>Device id<input id="td" placeholder="auto"></label></div>
    ${ep({ id: "e-status", path: "/v1/status", free: true, example: "/v1/status", bn: "প্রতিটা সার্ভার এখন চলছে কিনা আর সাম্প্রতিক সমস্যা। অ্যাপে \"সার্ভারে সমস্যা\" দেখাতে এটা ব্যবহার করুন।" })}
    ${ep({ id: "e-me", path: "/v1/me", example: "/v1/me", bn: "আপনার key-এর নাম, মেয়াদ, দৈনিক সীমা আর আজকের ব্যবহার।" })}
    ${ep({ id: "e-home", path: "/v1/home", example: "/v1/home", bn: "ট্রেন্ডিং আর নতুন আপলোড, সব সার্ভার মিলিয়ে।" })}
    ${ep({ id: "e-search", path: "/v1/search", example: "/v1/search?q=dark", params: [["q", "যা খুঁজবেন (২+ অক্ষর)"]], bn: "সব সার্ভারে একসাথে খোঁজা। প্রতিটায় <code>source</code>, <code>id</code>, <code>path</code>, পোস্টার, সাল, ধরন।" })}
    ${ep({ id: "e-detail", path: "/v1/detail", example: "/v1/detail?source=s1&id=&path=", params: [["source", "s1 / s2 / s3"], ["id", "খোঁজার ফলাফলের id"], ["path", "দরকারে (খোঁজায় থাকে)"]], bn: "গল্প, সিজন ও পর্ব, অভিনেতা।" })}
    ${ep({ id: "e-streams", path: "/v1/streams", example: "/v1/streams?source=s1&id=&title=Dark&season=1&episode=1", params: [["source, id, path", "খোঁজা থেকে"], ["title", "দিলে অন্য সার্ভারের লিংকও আসে"], ["season, episode", "সিরিজের জন্য"]], bn: "চালানোর সব লিংক: quality, format, ভাষা, আর প্লেয়ারে দেওয়ার মতো <code>play</code> লিংক। সাবটাইটেল <code>captions</code>-এ।" })}
    ${ep({ id: "e-tmdb", path: "/v1/tmdb", example: "/v1/tmdb?id=550&type=movie", params: [["id", "TMDB id"], ["type", "movie / tv"], ["season, episode", "tv হলে"], ["streams=0", "শুধু মিল আর iframe, লিংক ছাড়া"]], bn: "TMDB ID দিয়ে খোঁজা। নাম মিলিয়ে সব সার্ভারে খুঁজে দেয় — সাথে <code>embed</code> লিংক, তৈরি <code>iframe</code> কোড আর সব <code>play</code> লিংক।" })}
    ${ep({ id: "e-tv", path: "/v1/tv", example: "/v1/tv?q=sports", params: [["q", "নাম দিয়ে ছাঁকা (ইচ্ছামতো)"]], bn: "Live TV-এর সব চ্যানেল, ব্যাকআপ লিংক আর <code>play</code> লিংকসহ।" })}
    ${ep({ id: "e-check", path: "/v1/check", example: "/v1/check?url=https%3A%2F%2Fexample.com%2Fv.m3u8", params: [["url", "যে ভিডিও লিংক চেক করবেন"], ["referer", "দরকারে"]], bn: "একটা ভিডিও লিংক এখন চলছে কিনা।" })}
  </section>

  <section id="code" class="card">
    <div class="slabel">Examples</div><h2>কোড উদাহরণ</h2>
    <div class="tabs"><span class="tab on" data-g="c" data-t="a">Android</span><span class="tab" data-g="c" data-t="w">Website</span><span class="tab" data-g="c" data-t="p">Python</span></div>
    <div class="tabpane on" data-g="c" data-t="a">${codebox(android)}</div>
    <div class="tabpane" data-g="c" data-t="w">${codebox(web)}</div>
    <div class="tabpane" data-g="c" data-t="p">${codebox(python)}</div>
  </section>

  <section id="errors" class="card">
    <div class="slabel">Errors</div><h2>Error-এর মানে</h2>
    <table>
      <tr><th>code</th><th>কী করবেন</th></tr>
      <tr><td><code>NO_KEY</code> / <code>BAD_KEY</code></td><td>key ঠিকমতো পাঠান</td></tr>
      <tr><td><code>KEY_OFF</code> / <code>KEY_EXPIRED</code></td><td>মালিকের সাথে যোগাযোগ করুন</td></tr>
      <tr><td><code>KEY_IN_USE</code></td><td>মালিককে "Free device" করতে বলুন</td></tr>
      <tr><td><code>DAILY_LIMIT</code></td><td>রাত ১২টা (UTC) পর আবার</td></tr>
      <tr><td><code>SERVER_ERROR</code></td><td><a href="/status">Status</a> দেখে একটু পরে চেষ্টা করুন</td></tr>
    </table>
  </section>

  <section id="faq" class="card">
    <div class="slabel">FAQ</div><h2>প্রশ্ন-উত্তর</h2>
    <details><summary>একটা মুভিতে একাধিক লিংক কেন?</summary><p class="muted">সব সার্ভারের quality ও ভাষা একসাথে আসে। প্রথমটা না চললে পরেরটা চালান।</p></details>
    <details><summary>সার্ভার বন্ধ কিনা কীভাবে জানবো?</summary><p class="muted"><a href="/status">Status</a> বা <code>/v1/status</code>। প্রতি কয়েক মিনিটে নিজে চেক হয়।</p></details>
    <details><summary>ফোন বদলালে?</summary><p class="muted"><code>KEY_IN_USE</code> আসবে। মালিক "Free device" করলে নতুন ফোনে চলবে।</p></details>
    <details><summary>সাবটাইটেল?</summary><p class="muted"><code>/v1/streams</code>-এর <code>captions</code>-এ।</p></details>
  </section>

  <script>
  (function(){
    var k=document.getElementById("tk"),d=document.getElementById("td");
    try{k.value=localStorage.getItem("cdapi_key")||"";d.value=localStorage.getItem("cdapi_dev")||("web-"+Math.random().toString(36).slice(2,10));}catch(e){}
    window.tryIt=function(btn){var box=btn.closest(".endpoint"),out=box.querySelector(".out"),p=box.querySelector("[data-try]").value.trim();
      try{localStorage.setItem("cdapi_key",k.value.trim());localStorage.setItem("cdapi_dev",d.value.trim());}catch(e){}
      out.style.display="block";out.textContent="Loading…";
      fetch(p,{headers:{"X-API-Key":k.value.trim(),"X-Device-Id":d.value.trim()}}).then(function(r){return r.text()}).then(function(t){try{out.textContent=JSON.stringify(JSON.parse(t),null,2).slice(0,6000)}catch(e){out.textContent=t.slice(0,3000)}}).catch(function(e){out.textContent=String(e)})};
    fetch("/v1/status").then(function(r){return r.json()}).then(function(j){document.getElementById("banner").innerHTML='<span><span class="dot '+(j.all_working?"ok":"bad")+'"></span>'+(j.all_working?"সব সার্ভার চলছে":"সমস্যা: "+j.summary)+'</span><a class="muted" href="/status">বিস্তারিত →</a>'}).catch(function(){});
  })();
  </script>`;
  return page("Docs", body, "/");
}

function playerPage() {
  return page("Test player", `
  <div class="hero" style="padding:28px 0 4px"><img class="herologo" src="/logo.jpg" alt="" style="width:64px;height:64px;border-radius:18px"><h1 style="font-size:28px;margin-top:14px"><span class="g">টেস্ট প্লেয়ার</span></h1><p class="lead">key দিয়ে খুঁজে, সব লিংক দেখে চালিয়ে দেখুন।</p></div>
  <div class="card"><div class="form">
    <label class="wide">API key<input id="k" placeholder="cdk_..."></label>
    <label>খুঁজুন<input id="q" placeholder="নাম" onkeydown="if(event.key==='Enter')go()"></label>
    <button class="primary" onclick="go()">Search</button></div>
    <p id="msg" class="muted"></p></div>
  <div class="card" id="tmdbCard"><div class="slabel">TMDB → iframe</div><h2>TMDB ID দিয়ে চালান</h2>
    <p class="muted">TMDB ID দিন, সাথে সাথে iframe কোড তৈরি হবে আর নিচে ভিডিও চলবে।</p>
    <div class="form"><label>ধরন<select id="tt" onchange="tm()"><option value="movie">Movie</option><option value="tv">TV / Series</option></select></label>
      <label>TMDB ID<input id="ti" inputmode="numeric" placeholder="550" oninput="tm()"></label>
      <label class="tvx">Season<input id="ts" type="number" min="1" value="1" oninput="tm()"></label><label class="tvx">Episode<input id="te" type="number" min="1" value="1" oninput="tm()"></label></div>
    <div class="codebox"><button class="cp" type="button" onclick="navigator.clipboard.writeText($('tcode').textContent);this.textContent='Copied ✓'">Copy</button><pre id="tcode">TMDB ID দিন…</pre></div>
    <button class="primary" type="button" onclick="tplay()">▶ এখানে চালান</button>
    <div id="tprev"></div></div>
  <div class="card" id="resCard" style="display:none"><h2>ফলাফল</h2><div class="results" id="res"></div></div>
  <div class="card" id="detCard" style="display:none"><h2 id="dt"></h2><p id="ds" class="muted"></p>
    <div id="eps" class="links"></div><h3>লিংক</h3><div class="links" id="links"></div><video id="v" controls playsinline></video></div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js"></script>
  <script>
  const $=(i)=>document.getElementById(i);
  let dev="";try{dev=localStorage.getItem("cdapi_dev")||"";if(!dev){dev="web-"+Math.random().toString(36).slice(2,12);localStorage.setItem("cdapi_dev",dev)}$("k").value=localStorage.getItem("cdapi_key")||""}catch(e){dev="web-"+Math.random().toString(36).slice(2,12)}
  async function call(p){try{localStorage.setItem("cdapi_key",$("k").value.trim())}catch(e){};const r=await fetch(p,{headers:{"X-API-Key":$("k").value.trim(),"X-Device-Id":dev}});const j=await r.json();if(!j.ok)throw new Error(j.error?j.error.code+": "+j.error.message:"Error");return j}
  function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
  async function go(){$("msg").textContent="খোঁজা হচ্ছে…";try{const j=await call("/v1/search?q="+encodeURIComponent($("q").value));$("msg").textContent=j.results.length+"টা পাওয়া গেছে";$("resCard").style.display="";
    $("res").innerHTML=j.results.map((r,i)=>'<div class="res" data-i="'+i+'"><img src="'+esc(r.poster)+'" loading="lazy"><b>'+esc(r.title)+'</b><span class="muted"><span class="src '+r.source+'">'+r.source+'</span>'+r.also.map(a=>'<span class="src '+a.source+'">'+a.source+'</span>').join("")+' '+r.type+'</span></div>').join("");
    [...document.querySelectorAll(".res")].forEach(el=>el.onclick=()=>open(j.results[el.dataset.i]))}catch(e){$("msg").textContent=e.message}}
  let cur=null;
  async function open(r){cur=r;$("detCard").style.display="";$("dt").textContent=r.title;$("ds").textContent="লোড হচ্ছে…";$("links").innerHTML="";$("eps").innerHTML="";$("detCard").scrollIntoView({behavior:"smooth"});
    try{const d=await call("/v1/detail?source="+r.source+"&id="+encodeURIComponent(r.id)+"&path="+encodeURIComponent(r.path||""));$("ds").textContent=d.synopsis||"";
      if(d.seasons&&d.seasons.length&&d.seasons[0].episodes.length){$("eps").innerHTML=d.seasons.map(s=>s.episodes.map(e=>'<button class="mini" onclick="links('+s.season+','+e+',this)">S'+s.season+' E'+e+'</button>').join("")).join("")}else links(0,0)}catch(e){$("ds").textContent=e.message}}
  async function links(se,ep,btn){document.querySelectorAll("#eps .mini").forEach(b=>b.classList.remove("on"));if(btn)btn.classList.add("on");$("links").textContent="লিংক আনা হচ্ছে…";try{const j=await call("/v1/streams?source="+cur.source+"&id="+encodeURIComponent(cur.id)+"&path="+encodeURIComponent(cur.path||"")+"&title="+encodeURIComponent(cur.title)+"&season="+se+"&episode="+ep);
    if(!j.streams.length){$("links").textContent=(j.note||"কোনো লিংক পাওয়া যায়নি।");return}
    $("links").innerHTML=j.streams.map((s,i)=>'<button class="mini" data-i="'+i+'"><span class="src '+s.source+'">'+s.source+'</span>'+esc(s.quality)+' · '+s.format+(s.audio?' · '+esc(s.audio):'')+'</button>').join("");
    [...$("links").querySelectorAll("button")].forEach(b=>b.onclick=()=>{$("links").querySelectorAll("button").forEach(x=>x.classList.remove("on"));b.classList.add("on");play(j.streams[b.dataset.i].play,j.streams[b.dataset.i].format)})}catch(e){$("links").textContent=e.message}}
  function turl(){const t=$("tt").value,id=($("ti").value||"").replace(/\\D/g,"");if(!id)return "";return location.origin+"/embed/"+(t==="tv"?"tv/"+id+"/"+($("ts").value||1)+"/"+($("te").value||1):"movie/"+id)+"?key="+encodeURIComponent($("k").value.trim()||"cdk_your_key")}
  function tm(){document.querySelectorAll(".tvx").forEach(e=>e.style.display=$("tt").value==="tv"?"":"none");const u=turl();$("tcode").textContent=u?'<iframe src="'+u+'" width="100%" height="100%" frameborder="0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>':"TMDB ID দিন…"}
  function tplay(){const u=turl();if(!u){$("tcode").textContent="আগে TMDB ID দিন";return}try{localStorage.setItem("cdapi_key",$("k").value.trim())}catch(e){}$("tprev").innerHTML='<iframe src="'+esc(u)+'" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0;border-radius:18px;margin-top:14px;background:#000"></iframe>'}
  tm();$("k").addEventListener("input",tm);
  let hls=null;function play(u,f){const v=$("v");if(hls){hls.destroy();hls=null}
    const old=document.getElementById("emb");if(old)old.remove();
    if(f==="EMBED"){v.pause();v.style.display="none";const fr=document.createElement("iframe");fr.id="emb";fr.src=u;fr.allowFullscreen=true;fr.setAttribute("allow","autoplay; fullscreen; encrypted-media; picture-in-picture");fr.style.cssText="width:100%;aspect-ratio:16/9;border:0;border-radius:18px;margin-top:12px;background:#000";v.after(fr);return}
    v.style.display="";
    if(f==="HLS"&&window.Hls&&Hls.isSupported()){hls=new Hls();hls.loadSource(u);hls.attachMedia(v)}else v.src=u;v.play().catch(()=>{})}
  </script>`, "/player");
}

/** /download — public page with the newest phone and TV APKs. */
async function downloadPage(env, origin) {
  let phone = null, tv = null;
  try { phone = await latestRelease(env, "phone", false); tv = await latestRelease(env, "tv", false); } catch (_) {}
  const mb = (n) => (n / 1048576).toFixed(1) + " MB";
  const card = (r, app, icon, title, sub) => `<div class="card" style="text-align:center">
    <div style="font-size:40px">${icon}</div><h2>${title}</h2><p class="muted">${sub}</p>
    ${r ? `<p><span class="pill on">v${esc(r.name || String(r.code))}</span> <span class="muted">${mb(r.size)} · ${new Date(r.created_at).toISOString().slice(0, 10)}</span></p>
      <a class="btn primary" href="/dl/${app}/latest.apk">⬇ Download APK</a>
      ${r.notes ? `<details style="text-align:left;margin-top:16px"><summary>কী নতুন</summary><div class="muted" style="white-space:pre-line">${esc(r.notes)}</div></details>` : ""}`
      : `<p class="muted">শীঘ্রই আসছে।</p>`}</div>`;
  return page("Download", `
  <div class="hero" style="padding:28px 0 4px"><img class="herologo" src="/logo.jpg" alt="Cinedor"><h1 style="margin-top:16px"><span class="g">Cinedor ডাউনলোড</span></h1>
    <p class="lead">মুভি, সিরিজ আর Live TV — ফোন ও Android TV-র জন্য।</p></div>
  <div class="grid2">${card(phone, "phone", "📱", "Cinedor", "Android ফোনের জন্য")}${card(tv, "tv", "📺", "Cinedor TV", "Android TV ও TV বক্সের জন্য")}</div>
  <div class="card"><h2>কীভাবে ইনস্টল করবেন</h2><div class="grid3">
    <div class="step"><div class="n">1</div><b>ডাউনলোড</b><span class="muted">উপরের বোতাম চাপুন।</span></div>
    <div class="step"><div class="n">2</div><b>অনুমতি দিন</b><span class="muted">"Install unknown apps" চালু করুন।</span></div>
    <div class="step"><div class="n">3</div><b>ইনস্টল</b><span class="muted">আগের Cinedor থাকলে তার উপরেই আপডেট হবে — কিছু মুছবে না।</span></div>
  </div></div>`, "/download");
}

/** /embed/movie/:tmdb and /embed/tv/:tmdb/:season/:episode — a full-size player meant for an <iframe>. */
function embedPage(type, id, se, ep) {
  const cfg = JSON.stringify({ type, id, se, ep });
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Cinedor Player</title><link rel="icon" href="/logo.jpg">
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#000;color:#f3f6ff;font:14px/1.5 Inter,system-ui,-apple-system,"Hind Siliguri","Noto Sans Bengali",Roboto,sans-serif;overflow:hidden}
#stage{position:fixed;inset:0;background:#000}video,iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000}
#cover{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(500px 300px at 30% 20%,rgba(34,211,238,.25),transparent 70%),radial-gradient(500px 300px at 75% 80%,rgba(139,92,246,.3),transparent 70%),#04050c;background-size:cover;background-position:center;z-index:3}
#cover .box{text-align:center;padding:22px 26px;border-radius:24px;background:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.04));border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 20px 60px rgba(0,0,0,.5);max-width:86%}
#cover img{width:54px;height:54px;border-radius:15px;box-shadow:0 0 30px rgba(139,92,246,.6)}#cover b{display:block;font-size:17px;margin:10px 0 2px}#msg{color:#b9c1d9;font-size:13px}
.spin{width:26px;height:26px;margin:12px auto 0;border-radius:50%;border:3px solid rgba(255,255,255,.15);border-top-color:#22d3ee;animation:r .8s linear infinite}@keyframes r{to{transform:rotate(360deg)}}
#bar{position:absolute;left:10px;right:10px;top:10px;z-index:5;display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:7px 8px;border-radius:18px;background:linear-gradient(160deg,rgba(20,22,40,.55),rgba(10,12,24,.35));border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(18px) saturate(1.6);-webkit-backdrop-filter:blur(18px) saturate(1.6);box-shadow:inset 0 1px 0 rgba(255,255,255,.2);transition:opacity .3s;opacity:0;pointer-events:none}
body.ui #bar{opacity:1;pointer-events:auto}#bar .t{font-weight:800;margin:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40%}
#bar button,#bar select{font:inherit;font-size:12px;font-weight:700;color:#fff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:5px 11px;cursor:pointer}
#bar button.on{background:linear-gradient(120deg,#22d3ee,#8b5cf6 60%,#e879f9);border-color:transparent}#bar select option{color:#000}.sp{flex:1}
</style></head><body class="ui"><div id="stage"><video id="v" controls playsinline></video>
<div id="cover"><div class="box"><img src="/logo.jpg" alt=""><b id="ct">Cinedor</b><div id="msg">ভিডিও খোঁজা হচ্ছে…</div><div class="spin" id="spin"></div></div></div>
<div id="bar"><span class="t" id="bt">Cinedor</span><span id="srv"></span><select id="ql" aria-label="Quality"></select><span class="sp"></span><span id="epn"></span></div></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js"></script>
<script>
const C=${cfg},$=(i)=>document.getElementById(i),qs=new URLSearchParams(location.search);
let key=qs.get("key")||"",dev="";try{key=key||localStorage.getItem("cdapi_key")||"";dev=localStorage.getItem("cdapi_dev")||"";if(!dev){dev="emb-"+Math.random().toString(36).slice(2,12);localStorage.setItem("cdapi_dev",dev)}}catch(e){dev="emb-"+Math.random().toString(36).slice(2,12)}
const say=(t,stop)=>{$("msg").textContent=t;if(stop)$("spin").style.display="none"};
const rank=(s)=>(s.format==="EMBED"?0:1000)+(parseInt(s.quality)||500)+(s.format==="HLS"?5:0);
let hls=null,streams=[],groups={},cur="";
function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
function play(s){const v=$("v");if(hls){hls.destroy();hls=null}const old=$("emb");if(old)old.remove();$("cover").style.display="none";
  if(s.format==="EMBED"){v.pause();v.removeAttribute("src");v.style.display="none";const f=document.createElement("iframe");f.id="emb";f.src=s.play;f.allowFullscreen=true;f.setAttribute("allow","autoplay; fullscreen; encrypted-media; picture-in-picture");v.after(f);return}
  v.style.display="";const t=v.currentTime||0;
  if(s.format==="HLS"&&window.Hls&&Hls.isSupported()){hls=new Hls();hls.loadSource(s.play);hls.attachMedia(v);hls.on(Hls.Events.ERROR,(e,d)=>{if(d.fatal)next()})}else{v.src=s.play}
  if(t)v.currentTime=t;v.play().catch(()=>{});v.onerror=()=>next()}
function next(){const list=groups[cur]||[];const i=list.indexOf(cur_s);const n=list[i+1]||Object.values(groups).flat().find(x=>x!==cur_s&&!x.tried);if(n){n.tried=true;pick(n)}else{$("cover").style.display="";say("এই ভিডিও এখন চলছে না। একটু পরে আবার চেষ্টা করুন।",true)}}
let cur_s=null;
function pick(s){cur_s=s;s.tried=true;cur=s.source;[...$("srv").children].forEach(b=>b.classList.toggle("on",b.dataset.s===cur));
  const list=groups[cur];$("ql").innerHTML=list.map((x,i)=>'<option value="'+i+'"'+(x===s?" selected":"")+'>'+esc(x.format==="EMBED"?"Player":x.quality)+(x.audio?" · "+esc(x.audio):"")+'</option>').join("");play(s)}
$("ql").onchange=()=>pick(groups[cur][$("ql").value]);
let hide;const poke=()=>{document.body.classList.add("ui");clearTimeout(hide);hide=setTimeout(()=>document.body.classList.remove("ui"),3500)};
["mousemove","touchstart","keydown"].forEach(e=>addEventListener(e,poke,{passive:true}));
function go(se,ep){location.href="/embed/tv/"+C.id+"/"+se+"/"+ep+location.search}
(async()=>{
  if(!key){say("এই প্লেয়ারে API key লাগবে (?key=cdk_…)।",true);return}
  try{
    const r=await fetch("/v1/tmdb?id="+C.id+"&type="+C.type+(C.type==="tv"?"&season="+C.se+"&episode="+C.ep:""),{headers:{"X-API-Key":key,"X-Device-Id":dev}});
    const j=await r.json();if(!j.ok)throw new Error(j.error?j.error.message:"Error");
    const name=j.tmdb.title+(C.type==="tv"?" · S"+C.se+" E"+C.ep:"");$("ct").textContent=name;$("bt").textContent=name;document.title=name+" · Cinedor";
    if(j.tmdb.poster)$("cover").style.backgroundImage="linear-gradient(rgba(4,5,12,.6),rgba(4,5,12,.85)),url("+j.tmdb.poster+")";
    if(C.type==="tv")$("epn").innerHTML=(C.ep>1?'<button onclick="go('+C.se+','+(C.ep-1)+')">◀ আগের</button> ':'')+'<button onclick="go('+C.se+','+(C.ep+1)+')">পরের ▶</button>';
    streams=(j.streams||[]).sort((a,b)=>rank(b)-rank(a));
    if(!streams.length){say(j.match?"এই পর্বের ভিডিও এখনো আসেনি।":"এই টাইটেল এখনো Cinedor-এ নেই।",true);return}
    groups={};streams.forEach(s=>(groups[s.source]=groups[s.source]||[]).push(s));
    const order=Object.keys(groups).sort((a,b)=>rank(groups[b][0])-rank(groups[a][0]));
    $("srv").innerHTML=order.map((k,i)=>'<button data-s="'+k+'">Server '+(i+1)+'</button>').join(" ");
    [...$("srv").children].forEach(b=>b.onclick=()=>pick(groups[b.dataset.s][0]));
    pick(groups[order[0]][0]);poke();
    if(C.type==="tv")$("v").onended=()=>go(C.se,C.ep+1);
  }catch(e){say(e.message,true)}
})();
</script></body></html>`;
}

// ------------------------------------------------------------------ entry

export default {
  // Cron trigger (Settings → Triggers → Cron, e.g. every 5 minutes): keeps the status fresh.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runChecks(env).catch(() => {}));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    try {
      if (url.pathname.startsWith("/v1/")) return await api(request, env, url, ctx);
      if (url.pathname.startsWith("/app/") || url.pathname.startsWith("/dl/")) return await appRoutes(request, env, url, ctx);
      if (url.pathname === "/download") return html(await downloadPage(env, url.origin));
      if (url.pathname === "/status") return html(statusPage());
      if (url.pathname === "/logo.jpg" || url.pathname === "/favicon.ico") {
        const bin = Uint8Array.from(atob(LOGO_B64), (c) => c.charCodeAt(0));
        return new Response(bin, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800" } });
      }
      if (url.pathname === "/panel" || url.pathname.startsWith("/panel/")) return await panel(request, env, url);
      if (url.pathname === "/player") return html(playerPage());
      const em = url.pathname.match(/^\/embed\/(movie|tv)\/(\d+)(?:\/(\d+)\/(\d+))?\/?$/);
      if (em) return html(embedPage(em[1], em[2], Number(em[3] || 1), Number(em[4] || 1)), 200, { "Content-Security-Policy": "frame-ancestors *" });
      if (url.pathname === "/" || url.pathname === "/docs") return html(docsPage(url.origin));
      return err(404, "NOT_FOUND", "Not found.");
    } catch (e) {
      return err(500, "SERVER_ERROR", String((e && e.message) || e));
    }
  },
};
