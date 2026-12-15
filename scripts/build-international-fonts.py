#!/usr/bin/env python3
"""Build the optional MenuFits WOFF2 family assets from checked Google Fonts sources."""
import concurrent.futures as cf
from hashlib import sha256
import json
from pathlib import Path
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

BASE = Path(__file__).resolve().parents[1] / 'assets' / 'fonts'
SOURCE=Path(sys.argv[1])
VERIFY_ONLY='--verify-existing' in sys.argv[2:]
META = json.loads((SOURCE / 'official-sources.json').read_text(encoding='utf-8-sig'))
REV = '99c71a05dd6b9e1224bd42d3ecef52ad91f72f65'
SPECS = json.loads(r'''[["notosans","world-sans","World Sans","欧文拡張・ギリシャ・キリル","Latin Extended, Greek, Cyrillic",null],["notoserif","world-serif","World Serif","欧文拡張・ギリシャ・キリル","Latin Extended, Greek, Cyrillic",null],["notosansjp","japanese","Japanese","かな・常用の漢字","kana and common kanji","jp"],["notosanskr","korean","Korean","ハングル","Hangul","kr"],["notosanssc","chinese-simplified","Chinese Simplified","中国語・簡体字","Simplified Chinese","sc"],["notosanstc","chinese-traditional","Chinese Traditional","中国語・繁体字","Traditional Chinese","tc"],["notosansarabic","arabic-sans","Arabic Sans","アラビア文字・読みやすい","Arabic, sans","arab"],["notonaskharabic","arabic-naskh","Arabic Naskh","アラビア文字・伝統書体","Arabic, Naskh","arab"],["notosansdevanagari","devanagari","Devanagari","デーヴァナーガリー","Devanagari","deva"],["notosansthai","thai","Thai","タイ文字","Thai","thai"]]''')
BASE.mkdir(parents=True, exist_ok=True)

def legacy(codec, first, last, second):
    cps = set()
    for a in range(first, last + 1):
        for b in second:
            try:
                s = bytes([a, b]).decode(codec)
            except UnicodeDecodeError:
                continue
            if len(s) == 1:
                cps.add(ord(s))
    return cps

def common_region(region):
    extras = set(range(0x3000,0x31C0)) | set(range(0xFF00,0xFFEF)) | {0x2014,0x2015,0x2019,0x2026,0x9AD9,0xFA11}
    if region=='jp':
        return extras | legacy('euc_jp',0xA1,0xFE,range(0xA1,0xFF))
    if region=='kr':
        return extras | set(range(0xAC00,0xD7A4)) | set(range(0x1100,0x1200)) | set(range(0xA960,0xA980)) | set(range(0xD7B0,0xD800)) | set(range(0x3130,0x3190))
    if region=='sc':
        return extras | legacy('gb2312',0xA1,0xF7,range(0xA1,0xFF))
    if region=='tc':
        # Big5 repertoire, including both levels of ideographs, with reliable regional forms.
        return extras | legacy('big5',0xA1,0xF9,list(range(0x40,0x7F))+list(range(0xA1,0xFF)))
    return None

def rename(font, family, slug, static):
    names=font['name']
    namesToReplace={1,2,3,4,6,16,17,18,20,21,22,25}
    for nameid in namesToReplace:
        names.removeNames(nameID=nameid)
    style='Regular'
    post=f'MenuFits-{slug}-Regular'
    for nid,value in [(1,family),(2,style),(3,post+';MenuFits'),(4,family+' '+style),(6,post),(16,family),(17,style),(25,'MenuFits-'+slug)]:
        names.setName(value,nid,3,1,0x409)
        names.setName(value,nid,1,0,0)

def license_text(file):
    # Preserve the terms and copyright; normalize trailing whitespace and line endings.
    lines=file.read_text(encoding='utf-8').splitlines()
    return '\n'.join(line.rstrip() for line in lines).rstrip()+'\n'

def build(row):
    upstream, slug, title, _, _, region = row
    region=region or ''
    src=next(i for i in META if i['family']==upstream)
    assert f'/{REV}/ofl/{upstream}/' in src['url'], src
    ttf=SOURCE/f'{upstream}.ttf'
    assert sha256(ttf.read_bytes()).hexdigest()==src['ttfSha256'].lower(), src
    font=TTFont(ttf, recalcTimestamp=False)
    original=set(font.getBestCmap())
    axes={a.axisTag:a for a in font['fvar'].axes} if 'fvar' in font else {}
    regional=region in ('jp','kr','sc','tc')
    use={k:a.defaultValue for k,a in axes.items() if k!='wght'}
    if 'wght' in axes:
        use['wght']=400 if regional else (400,700)
    if use and not VERIFY_ONLY:
        font=instantiateVariableFont(font,use,inplace=False,updateFontNames=True)
    opt = subset.Options()
    opt.layout_features=['*']
    opt.name_IDs=['*']
    opt.name_languages=['*']
    opt.notdef_glyph=True
    opt.notdef_outline=True
    opt.hinting=False
    keep=set(font.getBestCmap())
    if regional:
        keep.intersection_update(common_region(region))
        keep.update(cp for cp in font.getBestCmap() if cp in {32,160}) # font-local space for shaping

    out=BASE/f'{slug}.woff2'
    copyfile=BASE/f'{slug}-OFL.txt'
    if not VERIFY_ONLY:
        if regional:
            cut=subset.Subsetter(options=opt)
            cut.populate(unicodes=keep)
            cut.subset(font)
        rename(font,'MF '+title,slug,regional)
        font.flavor='woff2'
        font.save(out)
        copyfile.write_text(license_text(SOURCE/f'{upstream}-OFL.txt'),encoding='utf-8',newline='\n')
    proof=TTFont(out)
    actual=set(proof.getBestCmap())
    # Some regional fonts retain additional cmap aliases for the same included glyph.
    assert keep.issubset(actual), (slug, sorted(keep - actual))
    assert actual.issubset(original), (slug, sorted(actual - original))
    assert copyfile.read_text(encoding='utf-8')==license_text(SOURCE/f'{upstream}-OFL.txt')
    assert proof['name'].getDebugName(1)=='MF '+title
    assert proof['name'].getDebugName(0)
    m={ 'family':'MF '+title,'file':out.name, 'license':copyfile.name,
        'sizeBytes':out.stat().st_size, 'sha256':sha256(out.read_bytes()).hexdigest(), 'codepoints':len(proof.getBestCmap()),
        'fontWeight':'400' if regional else '400 700', 'subsetting':{'jp':'JIS X 0208 (EUC-JP), kana and common punctuation','kr':'Hangul syllables and jamo, Korean punctuation','sc':'GB2312 common repertoire and punctuation','tc':'Big5 two-level repertoire and punctuation'}.get(region,'upstream cmap, roman; weight range limited'),
        'source':src['url'],'sourceOfl':src['license'],'sourceSha256':src['ttfSha256'].lower()}
    print(f'{slug}: {m["codepoints"]} chars; {m["sizeBytes"]} bytes',flush=True)
    return m

if __name__=='__main__':
    with cf.ThreadPoolExecutor(max_workers=5) as pool:
        result=list(pool.map(build,SPECS))
    (BASE/'manifest.json').write_text(json.dumps({'pin':REV, 'fonts':result}, ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
