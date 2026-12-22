# 读音

## 命名

文件名是“音节 + 声调”，声调用 1 到 4。`ü` 写成 `v`，例如 `v3.wav` 是 ǚ，`ve2.wav` 是 üé。

- 韵母单独读的时候，录音是它自成音节的读法：`i` `u` `v` 读 yi wu yu，`ui` `iu` `ie` `ve` 读 wei you ye yue。
- 声母没有单独的录音，用整个音节代替，例如 b 放的是 `bo1`，zh 放的是 `zhi1`。对应关系在 `js/app.js` 的 `ALIAS` 里。

## 格式

wav，22050 Hz，16 位，单声道，峰值统一到 −2.9 dB。

## 来源

| 文件 | 来源 | 许可 |
|---|---|---|
| 除下面四段以外的 252 段 | [davinfifield/mp3-chinese-pinyin-sound](https://github.com/davinfifield/mp3-chinese-pinyin-sound)，做过滤波、统一音量和裁剪 | Unlicense |
| `o1.wav` `o2.wav` `o3.wav` `o4.wav` | 项目作者找人录的，上面的库里没有这四段 | [MIT](../LICENSE) |

上游仓库没有写明录音人。
