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
| 除下面几段以外的 372 段 | [davinfifield/mp3-chinese-pinyin-sound](https://github.com/davinfifield/mp3-chinese-pinyin-sound)，做过滤波、统一音量和裁剪 | Unlicense |
| `eng1.wav` 到 `eng4.wav`、`ong1.wav` `ong3.wav` `ong4.wav` | 上面的库里没有单独的 eng 和 ong，这七段是把同一个库的 heng 和 hong 去掉开头的 h 得到的 | Unlicense |
| `ao4.wav` `ou4.wav` | 上面的库里这两段是错的，换成同一个库的 `hao4` 和 `hou4` 去掉开头的 h | Unlicense |
| `ong2.wav` `hong2.wav` | 上面的库里 `hong2` 是错的。`ong2` 是 `kong2` 去掉开头的 k，`hong2` 是 `hong1` 的 h 接上 `kong2` 的 ong | Unlicense |
| `o1.wav` `o2.wav` `o3.wav` `o4.wav` | 上面的库里没有这四段，用的是 npm 包 [pinyin-voice-data](https://www.npmjs.com/package/pinyin-voice-data) 1.0.0 里的 `voice/o1.mp3` 到 `voice/o4.mp3`，做过裁剪和统一音量 | MIT |

来源库里有三段内容和文件名对不上，重新从库里取的时候不要用原来的文件：

- `ao4.mp3` 和 `ao1.mp3` 是同一段声音，读的是 āo。
- `ou4.mp3` 读得像 ù。
- `hong2.mp3` 读得像 hóu。

`wei4.mp3` 的后面还录进了半声 wèi，`ui4.wav` 已经把它剪掉了。

两个来源都没有写明录音人。pinyin-voice-data 的许可证写在它的 `package.json` 里，包里没有作者名，也没有许可证全文。
