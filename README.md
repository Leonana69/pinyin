# 口 kǒu

一个字，被一张张嘴拼读出来。\
A word, spelled out by mouth after mouth.

**[Pinyin](https://leonana69.github.io/pinyin/)** · **[English](https://leonana69.github.io/pinyin/en/)**

This is a collaboration with [Mingge Zhong](https://art.yale.edu/people/students/mingge-zhong).

## 述 shù

拼音通过拉丁字母转写普通话的声音。然而，熟悉的字母并不意味着熟悉的发音。

语言常被想象成一座桥梁，而每一座桥梁，都必然将某些事物遗落在彼岸。没有一种语言系统能够完整地容纳另一种。字母无法承载声音的全部，翻译也无法保留词语所负载的所有重量。意义在流动，也在流失。

这个交互式网站探索文字、发音、身体与意义之间不稳定的关系。通过汉字、拼音、英语与嘴部影像之间的转换，作品呈现第二语言使用者的经验：嘴巴在学习一种语言时，仍然记忆着另一种。它重复、迟疑、出错，在表达与理解之间不断寻找位置。

借鉴爱德华·格里桑的“不透明性”理论，项目试图追问：交流是否必须以完整的理解为前提？

或许，语言将我们连接，并非因为一切都变得透明，而恰恰是因为那些始终无法被翻译的部分。

## Statement

Pinyin writes the sounds of Mandarin in Latin letters. Yet familiar letters do not mean familiar sounds.

Language is often imagined as a bridge, and every bridge must leave something behind on the far shore. No language can wholly contain another. Letters cannot carry the whole of a sound, and translation cannot keep all the weight a word bears. Meaning flows, and meaning slips away.

This interactive site explores the unstable relationship between writing, sound, body and meaning. Moving between Chinese characters, pinyin, English and footage of mouths, the work gives form to the experience of a second-language speaker: a mouth learning one language while still remembering another. It repeats, hesitates, makes mistakes, always searching for its place between expression and understanding.

Drawing on Édouard Glissant’s idea of opacity, the project asks: must communication rest on complete understanding?

Perhaps language connects us not because everything becomes transparent, but precisely because of what can never be translated.

## 观看 · Viewing

请打开声音。\
Turn the sound on.

输入汉字，按回车。每个拼音字母化作一张嘴，一个接一个开口，声音彼此交叠。\
Type Chinese and press Enter. Each pinyin letter becomes a mouth, opening one after another, the voices overlapping.

或者，选一个底部的成语。\
Or choose one of the idioms along the bottom.

点 **导出 Export**，把声音存成一个 WAV 文件。\
Click **Export** to save the sound as a single WAV file.

点 **述 shù**，听作品念出自己的自述；点 **Info**，读中英对照。\
Click **述 shù** to hear the work speak its own statement; click **Info** to read it in Chinese and English.

点 **口 kǒu**，回到开始。\
Click **口 kǒu** to begin again.

点 **EN** 进入英文版：输入英文，每个音标化作一张嘴。\
Click **EN** for the English version: type English, and each sound of the International Phonetic Alphabet becomes a mouth.

## Files

| | |
| --- | --- |
| `index.html`, `zh.js` | the Chinese page, and how Hanzi become pinyin letters |
| `en/index.html`, `en/en.js` | the English page, and how words become sounds |
| `app.js`, `style.css` | shared by both |
| `assets/zh/`, `assets/en/` | `footage/`, the trimmed clips; `sheets/` and `sound/`, built from them for the site |
| `assets/en/words.txt` | pronunciations, built from the [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) |
| `assets/archive/` | earlier footage, gifs and sounds the site no longer uses |
| `tools/build-sheets.sh` | rebuilds `sheets/` and `sound/` after a clip changes: `tools/build-sheets.sh en` |
| `tools/build-words.py` | rebuilds `words.txt` |

The English clips are numbered as in `assets/en/footage/recording-list.docx`.
