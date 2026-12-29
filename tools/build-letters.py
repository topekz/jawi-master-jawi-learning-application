import json
# char|name|audio|rumi|origin|note|examples
R='''ا|alif|alif|a|arab|Huruf vokal. Juga menjadi "rumah" bagi bunyi e, i, o dan u di awal kata.|ayam,api,mata
ب|ba|ba|b|arab|Satu titik di bawah.|batu,bola,rambut
ت|ta|ta|t|arab|Dua titik di atas. Fikirkan dua mata yang memandang ke atas.|tangan,batu,empat
ة|ta marbutah|ta-marbutah|t / h|arab|Ta simpul. Hanya di hujung kata serapan Arab, dibaca [t] atau [h].|adat,surah,zakat
ث|sa [tha]|sa|s (th)|arab|Tiga titik di atas. Hanya dalam kata serapan Arab.|hadis,warisan
ج|jim|jim|j|arab|Satu titik di dalam perut huruf.|jalan,baju,gajah
چ|ca|ca|c|melayu|Huruf tambahan Melayu: jim dengan TIGA titik. Bunyinya seperti "cawan".|cawan,kucing,baca
ح|ha [pedas]|ha|h|arab|Tiada titik. Untuk kata serapan Arab seperti hukum.|huruf,hakim,masyarakat_
خ|kha|kho|kh|arab|Satu titik di atas. Bunyi kh seperti khabar.|khabar,akhir
د|dal|dal|d|arab|Tiada titik. Tidak menyambung ke huruf selepasnya.|dua,duduk,adab
ذ|zal|zal|z (dh)|arab|Dal dengan satu titik di atas.|izin,azan
ر|ra|ro|r|arab|Tiada titik. Melengkung turun ke bawah garisan.|rumah,merah,telur
ز|zai|zai|z|arab|Ra dengan satu titik di atas.|zaman,zakat
س|sin|sin|s|arab|Tiga gigi kecil, tiada titik.|susu,nasi,bas
ش|syin|syin|sy|arab|Sin dengan tiga titik di atas. Bunyi sy seperti syarikat.|syarikat,mesyuarat
ص|sad|sod|s|arab|Bunyi s tebal dalam kata serapan Arab.|solat,sabar,khas
ض|dad|dod|d|arab|Sad dengan satu titik di atas.|fardu,wuduk
ط|ta [to]|to|t|arab|Bunyi t tebal dalam kata serapan Arab.|taat,tabiat
ظ|za [zo]|zo|z|arab|Ta tebal dengan satu titik di atas.|zalim,zohor
ع|ain|ain|a, i, u / k|arab|Bunyi dari kerongkong. Dalam kata serapan Arab seperti ilmu.|ilmu,doa,adat
غ|ghain|ghain|gh|arab|Ain dengan satu titik di atas.|maghrib
ڠ|nga|nga|ng|melayu|Huruf tambahan Melayu: ain dengan TIGA titik. SATU huruf Jawi untuk DUA huruf Rumi: ng.|bunga,tangan,kambing
ف|fa|fa|f|arab|Satu titik di atas.|fikir,huruf
ڤ|pa|pa|p|melayu|Huruf tambahan Melayu: fa dengan TIGA titik. Bunyinya seperti "padi".|pokok,api,lampu
ق|qaf|qaf|k / q|arab|Dua titik di atas. Di hujung kata Melayu jati, bunyi k ditulis dengan qaf.|adik,pokok,naik
ک|kaf|kaf|k|arab|Tiada titik dalam ejaan Jawi. Digunakan di awal dan tengah kata, serta di hujung kata serapan.|kaki,buku,coklat
ݢ|ga|ga|g|melayu|Huruf tambahan Melayu: kaf dengan SATU titik di atas. Dalam teks lain anda mungkin melihat گ (huruf Parsi), tetapi ejaan Jawi DBP menggunakan ݢ.|gigi,tiga,gula
ل|lam|lam|l|arab|Seperti mata kail. Naik tinggi dan melengkung di bawah garisan.|lampu,bola,kapal
م|mim|mim|m|arab|Kepala bulat kecil dengan ekor turun.|mata,lampu,malam
ن|nun|nun|n|arab|Mangkuk dalam dengan satu titik di atas.|nasi,tanah,ikan
و|wau|wau|w, u, o|arab|Konsonan [w], dan juga huruf vokal bagi bunyi u dan o.|warna,buku,bola
ۏ|va|va|v|melayu|Huruf tambahan Melayu: wau dengan satu titik di atas. Untuk kata serapan seperti video.|video,universiti
ه|ha|ha|h|arab|Berubah bentuk paling banyak: ه di hujung, ﻫ di awal, ﻬ di tengah.|hari,bahu,rumah
ء|hamzah|hamzah|k / hentian|arab|Tidak menyambung dengan mana-mana huruf. Memisahkan dua vokal, seperti laut.|laut,air,daun
ي|ya|ya|y, i, é|arab|Dua titik di bawah. Konsonan [y], dan juga vokal i serta é taling.|ikan,kaki,ayam
ى|ye|ye|e (pepet akhir)|arab|Ya TANPA titik. Untuk bunyi [e] pepet di hujung kata seperti metode, dan kata Arab seperti fatwa.|metode,fatwa
ڽ|nya|nya|ny|melayu|Huruf tambahan Melayu: tiga titik di ATAS apabila tunggal atau di hujung, tetapi di BAWAH (ڽـ) apabila di awal atau tengah kata.|nyamuk,banyak,tanya'''
A=set('اةدذرزوۏى')
o=[]
for l in R.split('\n'):
    c,n,a,r,g,t,e=l.split('|')
    o.append(dict(c=c,nama=n,audio='h:'+a,rumi=r,asal=g,nota=t,kelompok='A' if c in A else 'C' if c=='ء' else 'B',contoh=[x for x in e.split(',') if not x.endswith('_')]))
assert len(o)==37
json.dump(o,open('src/data/letters.json','w'),ensure_ascii=False,indent=0)
