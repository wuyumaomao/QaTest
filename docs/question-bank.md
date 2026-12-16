# 题库格式

ZIP 根目录放一份 questions.json 或 questions.xml，题图放在 images 目录内。ZIP 根目录直接包含清单与 images，打包时选择这两项。每道题使用一张同时包含题干和 A、B、C、D 的图片。

~~~text
questions.json
images/
  01.png
  02.png
~~~

## JSON

~~~json
{
  "title": "图形匹配示例",
  "questions": [
    { "image": "images/01.png", "answer": "B" },
    { "image": "images/02.png", "answer": "C" }
  ]
}
~~~

## XML

~~~xml
<?xml version="1.0" encoding="UTF-8"?>
<questionnaire>
  <title>图形匹配示例</title>
  <questions>
    <question><image>images/01.png</image><answer>B</answer></question>
    <question><image>images/02.png</image><answer>C</answer></question>
  </questions>
</questionnaire>
~~~

两种清单均使用 UTF-8。题目按清单顺序显示，图片路径从 ZIP 根目录开始，区分大小写，使用正斜杠。每份题库支持 1 至 250 道题，接受静态 PNG、JPEG 和 WebP。单个 ZIP 最大 32 MiB，单张题图最大 12 MiB、2400 万像素。

单选题答案写大写 A、B、C 或 D。JSON 清单支持四选二题，答案写成包含两个不同字母的数组，例如 `["A", "C"]`。两个选项都选对才算答对，顺序不限。导入成功后问卷为草稿，可继续分配账号和发布。
