from pathlib import Path
ROOT=Path('D:/Users/ssau2013/Desktop/micaps system/Micaps system4.0')
MOD=ROOT/'src/modules/operations'
# Normalize every copy of the merged UI, not just the business router.
for p in MOD.rglob('*.tsx'):
    text=p.read_text(encoding='utf-8')
    text=text.replace('Windy 预报图/探空', '模式预报图/剖面').replace('Windy 预报图', '模式预报图')
    text=text.replace('Anvilcast 14 天强天气 Spot', '多时效强天气单点资料')
    text=text.replace('Pandita 房产地灾评估与取证报告', '地块与灾害辅助报告')
    text=text.replace('(PANDITA DATA)', '').replace('数据源：Open-Meteo（ECMWF IFS / GFS / ICON）、RainViewer 雷达。', '模式与雷达来源见用户手册。')
    text=text.replace('L1B 原始辐射 NetCDF4', '生成网格示例 JSON（非 NetCDF）')
    text=text.replace('真实 GeoTIFF', '地理示例 SVG（非 GeoTIFF）')
    text=text.replace('定量色标渲染图 (Calibrated Image)', '色表示例 SVG')
    p.write_text(text,encoding='utf-8')
print('Business text normalized')
