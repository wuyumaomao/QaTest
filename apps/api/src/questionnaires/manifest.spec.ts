import { correctOption, parseManifest } from './manifest.js';

describe('题库清单', () => {
  it('以相同顺序读取 JSON 与 XML', () => {
    const title = '练习';
    const questions = [{ image: 'images/one.png', answer: 'B' }];
    expect(parseManifest('questions.json', JSON.stringify({ title, questions }))).toEqual({ title, questions });
    expect(parseManifest('questions.xml', '<questionnaire><title>练习</title><questions><question><image>images/one.png</image><answer>B</answer></question></questions></questionnaire>')).toEqual({ title, questions });
  });
  it('拒绝无效选项、缺字段和外部图片地址', () => {
    expect(() => parseManifest('questions.json', JSON.stringify({ title: '练习', questions: [{ image: 'images/../outside.png', answer: 'A' }] }))).toThrow();
    for (const question of [{ image: 'images/one.png', answer: 'F' }, { answer: 'A' }, { image: 'https://example.com/image.png', answer: 'A' }]) {
      expect(() => parseManifest('questions.json', JSON.stringify({ title: '练习', questions: [question] }))).toThrow();
    }
  });
  it('读取两个不同选项并按无序组合编码', () => {
    function parse(answer: string[]) {
      return parseManifest('questions.json', JSON.stringify({ title: '手影匹配', questions: [{ image: 'images/one.png', answer }] }));
    }
    expect(correctOption(parse(['C', 'A']).questions[0].answer)).toBe('AC');
    expect(correctOption(parse(['A', 'C']).questions[0].answer)).toBe('AC');
    for (const answer of [[], ['A'], ['A', 'A'], ['A', 'C', 'D'], ['A', 'E']]) {
      expect(() => parse(answer)).toThrow();
    }
  });
});
