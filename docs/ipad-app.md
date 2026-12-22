# 拼音岛做成 iPad 应用

状态：待办，排在主线后面，还没有动手。记录日期 2026-12-22。

## 结论

用 Capacitor（把网页打包成 iPad 应用的开源框架）把现在的网页装进 App，资源全部放在包里，不联网，也不重写。先做能加到主屏幕的网页版，在真 iPad 上确认流畅以后再打包。

现有代码已经能在 WKWebView（iPad 应用里显示网页的组件，Capacitor 用的也是它）里跑。验证方法是写一个临时外壳，从本地文件夹加载没有改动的代码，并拦掉所有外网请求。14 座岛、4 座灯塔和小故事都能玩到过关，没有报错。这次验证在 Mac 上做，真 iPad 上的流畅度和触摸还没有测过。

## 分三步做

| 步骤 | 做什么 | 做完怎么算 |
|---|---|---|
| 1. 加到主屏幕的网页版 | 加应用图标、应用清单和离线缓存（全部资源 17 MB） | 在 iPad 的 Safari 里添加到主屏幕后能全屏打开，断网能玩完一座岛，静音模式下有声音，画面不卡 |
| 2. 用 Capacitor 打包 | 把网页文件装进 App，存档换成原生存储，用 TestFlight（苹果的测试分发工具）发给几家试用 | 试用的家庭能装上，更新版本后进度还在 |
| 3. 决定要不要上架 | 核对备案、版号和审核要求 | 定下上架或者不上架 |

第一步不要开发者账号，也不用审核。第二步要买苹果开发者账号，每年 688 元。

## 现有代码里要留意的两处

- **声音，已经改好**：游戏只用 Web Audio 发声。按 WebKit 的默认规则，设备开了静音模式时这类声音会被静掉。2026-12-22 加了 `navigator.audioSession.type = 'playback'`，iOS 17 起有效，还没有在真 iPad 上听过。
- **存档，打包时改**：进度存在 `localStorage` 里。装进 App 以后，系统空间不足时可能清掉它，要换成 Capacitor 的 Preferences（存在系统的原生存储里）。

## 没选的方案

| 方案 | 没选的原因 | 什么情况改选它 |
|---|---|---|
| 自己写 Swift 外壳 | 存档、录音这些接口要自己写，也出不了安卓版 | 确定只做 iPad |
| 用 Swift 和 RealityKit 重写 | 约 2,800 行代码要重写，之后维护两套代码 | 不再要网页版，而且真机性能不够 |
| 用 Unity 重写 | 主程序要用 C# 重写，之后维护两套代码 | 要做很多带动作的 3D 角色 |

## 动手前重新核对的要求

下面是 2026-12-22 查到的，版本和政策会变。

- **开发工具**：Capacitor 9 要 Xcode 27，Xcode 27 要 macOS 26.6。上传 App Store 至少要用 Xcode 26。
- **测试分发**：TestFlight 每个版本能用 90 天，外部测试员最多 10,000 名。
- **审核**：苹果不收只把网站重新包一层的应用（审核指南 4.2）。
- **备案**：在国内上架，苹果要求部分 App 提供 ICP 备案号。有开发者说完全离线的 App 可以申诉豁免，也有人说豁免后仍可能被下架，没有找到官方明文。App 因此保持离线，不加账号同步和云端打分。
- **版号**：在国内上架，游戏要有版号。带游戏玩法的教育应用算不算游戏，没有查到明确界线。

来源：[Capacitor 9 升级说明](https://capacitorjs.com/docs/updating/9-0)、[Capacitor 存储说明](https://capacitorjs.com/docs/guides/storage)、[Xcode 系统要求](https://developer.apple.com/support/xcode/)、[苹果提审要求](https://developer.apple.com/support/upcoming-requirements/)、[TestFlight 说明](https://developer.apple.com/cn/help/app-store-connect/test-a-beta-version/overview-of-testflight/)、[开发者年费](https://developer.apple.com/cn/help/account/membership/enrolling-in-the-app/)、[审核指南](https://developer.apple.com/app-store/review/guidelines/)、[备案号和版号说明](https://developer.apple.com/cn/help/app-store-connect/reference/app-information/app-and-compliance-information)、[离线 App 备案的开发者讨论](https://www.v2ex.com/t/1141681)、[豁免申诉的经验文章](https://post.smzdm.com/p/ad7dgwwk/)、[WebKit 静音问题](https://bugs.webkit.org/show_bug.cgi?id=237322)
