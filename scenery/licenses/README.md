# 每日风景使用说明与授权索引

在 [博客首页](https://changyuan.blog/) 点击「授权存档」，可以查看当前照片的作者、取得时的声明原文、保存时间、文件版本和校验值。[新照片记录](#每日新增记录) 由 GitHub Actions 自动追加。原来 35 张照片的历史声明保留在本页，退出轮播后不重新排队。

## 每日更新

- 北京时间每天 00:23 计划换图，08:23 再检查一次。GitHub 调度和发布可能延后。同一天按日期选图，重跑不会额外翻一页。
- 首页最多展示最近 10 张照片，可用左右按钮或在触屏上横向滑动，另预备 2 张。每天用新图补位，超过 10 张时移走最早的一张。首批日期用于初始化顺序，不代表拍摄时间或此前的实际展示记录。
- [每日任务](https://github.com/Achangzhuohua/changyuan.blog/actions/workflows/scenery.yml) 从 Wikimedia Commons 的自然风景分类中翻页查找新图，只选明确的 CC0 或作者全球公有领域声明，并比对历史文件编号和图片校验值，避免重复使用。
- 首页和分享卡片优先从博客自己的域名加载照片。每日任务校验 JPG 与取得时的 SHA-256 是否一致，为当前 10 张和 2 张候选提供站内副本。初始图库直接复用现有文件，新照片使用 `scenery/rolling/`。从滚动窗口退出时，仅清理该目录中校验通过的过期副本。初始图库、授权记录和 Git 历史保留。
- 在需要高清增强、查看原图或读取已退出轮播的历史图片时，浏览器仍可能连接 Wikimedia。外部服务不可用时，首页可继续显示已缓存的标准图。
- 自动检查文件页版本、原图摘要和许可字段，有变化就暂停使用并保留旧记录。CC0 法律文本与已存副本不一致时不再自动引入新的 CC0 图片。复核失败时保留上次发布。新图不足时不循环使用旧图库，合格照片少于 10 张时只显示合格的部分。
- 在 [每日数据的提交记录](https://github.com/Achangzhuohua/changyuan.blog/commits/main/_data/scenery.json) 查看某天展示的图片编号。若定时任务停用，可从上方每日任务页面重新启用并选择 Run workflow。
- [更改前的博客版本](https://github.com/Achangzhuohua/changyuan.blog/tree/8be4677e5df6fe8bb9c0e3adb4095ad29be30d79) 保留在 Git 历史。旧版必应壁纸不属于本图库或下列授权范围。

## 如何核对授权

每个编号对应一张照片和一个同名 JSON 文件。statement 是取得时从文件页面提取的英文授权声明，合并了空白和换行。permanent_link 指向当时的历史版本。历史页面引用的模板可能更新，因此这里另存了声明文本。original_sha1 对应 Commons 原文件，used_image_sha256 对应取得时的 JPG。最初 35 张另有[校验清单](../catalog.json)。仓库的 [Git 提交历史](https://github.com/Achangzhuohua/changyuan.blog/commits/main/scenery/licenses) 记载每次追加。全站字体另见[字体与公式字体使用声明](../../FONT-LICENSES.txt)。

- **Public domain** 只选取带作者本人全球公有领域声明的照片。完整声明和当地法律不允许放弃版权时的使用许可见各张照片的记录。
- **CC0 1.0** 只选取明确标有 CC0 的照片。查看 [当时的 CC0 1.0 法律文本](cc0-1.0.txt)、[存档时间与 SHA-256](cc0-source.json) 和 [Creative Commons 官方页](https://creativecommons.org/publicdomain/zero/1.0/)。
- **平台说明备份** 包括 [站外使用原文](commons-reuse.wiki.txt)（[版本、作者及校验信息](commons-reuse.json)）、[免责声明原文](commons-disclaimer.wiki.txt)（[来源记录](commons-disclaimer.json)）及 [PD-self 模板](PD-self.wiki.txt)（[来源记录](PD-self.json)）。这些文件保存的是 Wikimedia Commons 贡献者发布的原始维基文本，依照 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 提供，作者列表见各来源记录的 history 链接。该文本许可与照片自身的授权相互独立。
- 本站软件许可不适用于这些图片、第三方说明和 CC0 条文。存档记录的是取得时的公开信息，不能保证上传者有权处分所有权利，也不代替对肖像、隐私、商标及当地规则的判断。

## 初始图库存档

| 图片 | 景名 | 作者 | 授权声明 | 存档时间（北京） | 证据 |
| --- | --- | --- | --- | --- | --- |
| [p01](../p01.jpg) | 梦莲湖 | Gorgo | Public domain | 2026-12-28 23:59:33 | [声明](p01.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1306932333) |
| [p02](../p02.jpg) | 晨光中的库克山 | Jolaus | CC0 1.0 | 2026-12-28 23:59:50 | [声明](p02.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1058589340) |
| [p03](../p03.jpg) | 胡克山谷 | Pseudopanax | Public domain | 2026-12-29 00:00:15 | [声明](p03.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=975426369) |
| [p04](../p04.jpg) | 路易斯湖 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-28 23:59:41 | [声明](p04.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1288027184) |
| [p05](../p05.jpg) | 秋日特卡波湖 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-29 00:00:24 | [声明](p05.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1069890692) |
| [p06](../p06.jpg) | 马瑟森湖的晨雾 | Pseudopanax | Public domain | 2026-12-28 23:59:38 | [声明](p06.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1148822995) |
| [p07](../p07.jpg) | 特卡波湖之秋 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-28 23:59:45 | [声明](p07.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=958024757) |
| [p08](../p08.jpg) | 蒂顿山脉 | Z3lvs | CC0 1.0 | 2026-12-28 23:59:45 | [声明](p08.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1300321585) |
| [p09](../p09.jpg) | 下龙湾 | Balon Greyjoy | CC0 1.0 | 2026-12-28 23:59:47 | [声明](p09.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1016322646) |
| [p10](../p10.jpg) | 普卡基湖的傍晚 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-28 23:59:47 | [声明](p10.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1214612852) |
| [p11](../p11.jpg) | 七湖盆地 | Graham Wall | Public domain | 2026-12-28 23:59:52 | [声明](p11.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1239884998) |
| [p12](../p12.jpg) | 冬日库克山 | lumoplank | CC0 1.0 | 2026-12-29 00:00:04 | [声明](p12.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1297482065) |
| [p13](../p13.jpg) | 秋日普卡基湖 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-29 00:00:21 | [声明](p13.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=951035532) |
| [p14](../p14.jpg) | 马瑟森湖的倒影 | Pseudopanax | Public domain | 2026-12-29 00:00:08 | [声明](p14.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1148821577) |
| [p15](../p15.jpg) | 格伦峡谷 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-29 00:00:07 | [声明](p15.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1274153731) |
| [p16](../p16.jpg) | 瓦卡蒂普湖与塞西尔峰 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-28 23:59:54 | [声明](p16.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=918935080) |
| [p17](../p17.jpg) | 玛丽安湖 | Pseudopanax | Public domain | 2026-12-28 23:59:56 | [声明](p17.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1205411532) |
| [p18](../p18.jpg) | 大提顿国家公园 | The People's Internet | CC0 1.0 | 2026-12-28 23:59:59 | [声明](p18.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=972628212) |
| [p19](../p19.jpg) | 特卡波湖日暮 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-29 00:00:00 | [声明](p19.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1180487471) |
| [p20](../p20.jpg) | 朱砂湖 | Fairsing | Public domain | 2026-12-29 00:00:05 | [声明](p20.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1111889466) |
| [p21](../p21.jpg) | 峡湾国家公园 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-29 00:00:16 | [声明](p21.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=955437324) |
| [p22](../p22.jpg) | 库克山 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-29 00:00:24 | [声明](p22.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=902395984) |
| [p23](../p23.jpg) | 太浩湖秋色 | Lisafern | CC0 1.0 | 2026-12-28 23:59:54 | [声明](p23.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=991376431) |
| [p24](../p24.jpg) | 南阿尔卑斯山的夏季 | lumoplank | CC0 1.0 | 2026-12-29 00:00:29 | [声明](p24.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1297482056) |
| [p25](../p25.jpg) | 下龙湾 | Balon Greyjoy | CC0 1.0 | 2026-12-29 00:00:02 | [声明](p25.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1016322794) |
| [p26](../p26.jpg) | 塞西尔峰 | Bernard Spragg. NZ | CC0 1.0 | 2026-12-29 00:00:18 | [声明](p26.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=887960287) |
| [p27](../p27.jpg) | 波拉波拉岛 | Taka-0905 | Public domain | 2026-12-29 00:00:19 | [声明](p27.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1091857096) |
| [p28](../p28.jpg) | 神奇峡湾 | lumoplank | CC0 1.0 | 2026-12-29 00:00:27 | [声明](p28.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1281834175) |
| [p29](../p29.jpg) | 马特洪峰 | 風景写真が好き | CC0 1.0 | 2026-12-29 00:00:14 | [声明](p29.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1324525187) |
| [p30](../p30.jpg) | 火山口湖 | Sushant Sakhalkar | CC0 1.0 | 2026-12-28 23:59:56 | [声明](p30.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1069917166) |
| [p31](../p31.jpg) | 日出时的马瑟森湖 | Pseudopanax | Public domain | 2026-12-29 00:00:26 | [声明](p31.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1100357212) |
| [p32](../p32.jpg) | 纪念碑谷 | Romain Guy | CC0 1.0 | 2026-12-28 23:59:40 | [声明](p32.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1252213818) |
| [p33](../p33.jpg) | 佩托湖上空 | Ethan Conley | CC0 1.0 | 2026-12-28 23:59:38 | [声明](p33.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=862442820) |
| [p34](../p34.jpg) | 托里海峡的落日 | Pseudopanax | Public domain | 2026-12-28 23:59:42 | [声明](p34.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1101523654) |
| [p35](../p35.jpg) | 马特洪峰 | 風景写真が好き | CC0 1.0 | 2026-12-28 23:59:35 | [声明](p35.json) · [当时版本](https://commons.wikimedia.org/w/index.php?oldid=1010321663) |

## 每日新增记录

点击编号查看取得时保存的完整 JSON。作者、图片网址和校验值都在记录里。这里也会提前记录候选图片，存档时间早于展示日期属于正常情况。

| 授权记录 | 景名 | 声明 | 存档时间（UTC） | 来源 | 详情 |
| --- | --- | --- | --- | --- | --- |
| [p70224598](p70224598.json) | 特卡波湖 | CC0 1.0 | 2026-12-28T16:40:05Z | [取得时的页面](https://commons.wikimedia.org/w/index.php?oldid=896060254) | [中文详情](https://changyuan.blog/scenery/credits/?photo=p70224598) |
| [p124576524](p124576524.json) | 下龙湾 | CC0 1.0 | 2026-12-28T16:40:06Z | [取得时的页面](https://commons.wikimedia.org/w/index.php?oldid=1016322652) | [中文详情](https://changyuan.blog/scenery/credits/?photo=p124576524) |
| [p39119210](p39119210.json) | 马瑟森湖 | Public domain | 2026-12-29T22:17:31Z | [取得时的页面](https://commons.wikimedia.org/w/index.php?oldid=1091659621) | [中文详情](https://changyuan.blog/scenery/credits/?photo=p39119210) |
| [p70713556](p70713556.json) | 库克山 | CC0 1.0 | 2026-12-30T22:15:15Z | [取得时的页面](https://commons.wikimedia.org/w/index.php?oldid=1178951984) | [中文详情](https://changyuan.blog/scenery/credits/?photo=p70713556) |
| [p52780054](p52780054.json) | 米尔福德峡湾 | Public domain | 2026-12-31T21:59:27Z | [取得时的页面](https://commons.wikimedia.org/w/index.php?oldid=852521627) | [中文详情](https://changyuan.blog/scenery/credits/?photo=p52780054) |
| [p27203750](p27203750.json) | 神奇峡湾 | CC0 1.0 | 2027-01-01T22:21:48Z | [取得时的页面](https://commons.wikimedia.org/w/index.php?oldid=1163922716) | [中文详情](https://changyuan.blog/scenery/credits/?photo=p27203750) |
