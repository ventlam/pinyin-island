# 读音

## 命名

文件名是“音节 + 声调”，声调用 1 到 4。`ü` 写成 `v`，例如 `v3.wav` 是 ǚ，`ve2.wav` 是 üé。

- 韵母单独读的时候，录音是它自成音节的读法：`i` `u` `v` 读 yi wu yu，`ui` `iu` `ie` `ve` 读 wei you ye yue，`in` `un` `vn` `ing` 读 yin wen yun ying。
- 反过来，yin wen yun ying 这些音节没有另存一份，放的是对应韵母的录音。对应关系在 `js/app.js` 的 `SAME` 里。
- 声母没有单独的录音，用整个音节代替，例如 b 放的是 `bo1`，zh 放的是 `zhi1`。对应关系在 `js/app.js` 的 `ALIAS` 里。

## 格式

wav，22050 Hz，16 位，单声道，峰值统一到 −2.9 dB。

## 来源

| 文件 | 来源 | 许可 |
|---|---|---|
| 除下面几段以外的 375 段 | [davinfifield/mp3-chinese-pinyin-sound](https://github.com/davinfifield/mp3-chinese-pinyin-sound)，做过滤波、统一音量和裁剪 | Unlicense |
| `eng1.wav` 到 `eng4.wav`、`ong1.wav` 到 `ong4.wav` | 上面的库里没有单独的 eng 和 ong，这八段是把同一个库的 heng 和 hong 去掉开头的 h 得到的 | Unlicense |
| `o1.wav` `o2.wav` `o3.wav` `o4.wav` | 上面的库里没有这四段，用的是 npm 包 [pinyin-voice-data](https://www.npmjs.com/package/pinyin-voice-data) 1.0.0 里的 `voice/o1.mp3` 到 `voice/o4.mp3`，做过裁剪和统一音量 | MIT |

两个来源都没有写明录音人。pinyin-voice-data 的许可证写在它的 `package.json` 里，包里没有作者名，也没有许可证全文。
