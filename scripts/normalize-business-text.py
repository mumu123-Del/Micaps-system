from pathlib import Path
ROOT=Path('D:/Users/ssau2013/Desktop/micaps system/Micaps system4.0/src/modules/operations')
# Project promotion is removed; operational uncertainty remains visible.
for p in ROOT.rglob('*.tsx'):
    text=p.read_text(encoding='utf-8')
    text=text.replace('实验性资料来自于风暴观察AI机器人🤖','实验性辅助资料 · 请以官方预警为准')
    text=text.replace('Pandita Data · Brain 7-Signal Geohazard Intelligence','七项指标灾害辅助评估')
    text=text.replace('Pandita Data · China Hazard Monitor','中国灾害监测')
    text=text.replace('Pandita Data · Simulations · Space Weather · Magnetometer','交互仿真 · 空间天气 · 地磁')
    text=text.replace('Anvilcast · 14-Day Global Severe Weather Explorer','多时效强天气资料检索')
    text=text.replace('Anvilcast · Spot Forecast','单点天气诊断')
    text=text.replace('UTC · Source: data.anvilcast.com','UTC')
    text=text.replace('用 20 多年真实强天气报告校准，每天更新。','其中数值摘要含合成演示，未在本系统验证校准或技巧。')
    p.write_text(text,encoding='utf-8')
print('Removed project promotion text')
