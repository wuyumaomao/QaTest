import { parseManifest } from './manifest.js';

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
});
