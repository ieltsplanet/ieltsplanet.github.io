/* Hafif dil katmanı: Türkçe metni, seçilen dile göre ekranda değiştirir. */
(function(){
var LANGS=[['tr','Türkçe'],['en','English'],['es','Español'],['fr','Français']];
var D={
'Ana sayfa':['Home','Inicio','Accueil'],
'Planım':['My plan','Mi plan','Mon plan'],
'Alıştırma':['Practice','Práctica','Entraînement'],
'Deneme':['Mock test','Simulacro','Test blanc'],
'Kelime':['Vocabulary','Vocabulario','Vocabulaire'],
'Rehber':['Guide','Guía','Guide'],
'Kurallar':['Rules','Reglas','Règles'],
'Geçmişim':['History','Historial','Historique'],
'Geçmiş':['History','Historial','Historique'],
'Giriş yap':['Log in','Iniciar sesión','Se connecter'],
'Giriş':['Log in','Entrar','Connexion'],
'Kayıt ol':['Sign up','Registrarse','S’inscrire'],
'IELTS’e':['Prepare','Prepárate','Prépare'],
'ücretsiz':['for IELTS','para el IELTS','l’IELTS'],
'hazırlan.':['for free.','gratis.','gratuitement.'],
'Bilgisayarda yapılan sınav ekranına benzeyen arayüzde Reading, Listening, Writing ve Speaking pratiği. Haftalık planın, kelime çalışman ve sınav kuralları da burada. Hesabını aç, hangi cihazdan girersen gir kaldığın yerden devam et.':[
'Practise Reading, Listening, Writing and Speaking in an interface that looks like the computer-delivered exam. Your weekly plan, vocabulary work and exam rules are here too. Create an account and pick up where you left off on any device.',
'Practica Reading, Listening, Writing y Speaking en una interfaz parecida al examen por ordenador. Aquí también tienes tu plan semanal, vocabulario y las reglas del examen. Crea una cuenta y continúa donde lo dejaste desde cualquier dispositivo.',
'Entraîne-toi en Reading, Listening, Writing et Speaking dans une interface proche de l’examen sur ordinateur. Ton plan hebdomadaire, ton vocabulaire et les règles de l’examen sont ici aussi. Crée un compte et reprends où tu t’es arrêté sur n’importe quel appareil.'],
'Alıştırmaya başla':['Start practising','Empezar a practicar','Commencer l’entraînement'],
'Hesap oluştur':['Create account','Crear cuenta','Créer un compte'],
'Haftalık planım':['My weekly plan','Mi plan semanal','Mon plan de la semaine'],
'Sınav bölümleri':['Exam sections','Partes del examen','Épreuves de l’examen'],
'60 dk · 40 soru':['60 min · 40 questions','60 min · 40 preguntas','60 min · 40 questions'],
'40 dk · 40 soru':['40 min · 40 questions','40 min · 40 preguntas','40 min · 40 questions'],
'Task 1 + Task 2':['Task 1 + Task 2','Task 1 + Task 2','Task 1 + Task 2'],
'kayıt al, dinle':['record and listen back','graba y escucha','enregistre et réécoute'],
'Kelime ve hızlı pratik':['Vocabulary and quick practice','Vocabulario y práctica rápida','Vocabulaire et pratique rapide'],
'Kartı çevir, kelimeyi öğren':['Flip the card, learn the word','Da la vuelta a la tarjeta y aprende la palabra','Retourne la carte, apprends le mot'],
'Hızlı kelime quizi':['Quick vocabulary quiz','Quiz rápido de vocabulario','Quiz de vocabulaire rapide'],
'10 soru, anında doğru/yanlış':['10 questions, instant right/wrong','10 preguntas, correcto/incorrecto al instante','10 questions, correction immédiate'],
'Mini okuma soruları':['Mini reading questions','Mini preguntas de lectura','Mini questions de lecture'],
'4–6 soruluk kısa setler':['Short sets of 4–6 questions','Series cortas de 4–6 preguntas','Courtes séries de 4 à 6 questions'],
'Oxford 5000 listesi':['Oxford 5000 list','Lista Oxford 5000','Liste Oxford 5000'],
'B2 ve C1, 2012 kelime':['B2 and C1, 2012 words','B2 y C1, 2012 palabras','B2 et C1, 2012 mots'],
'Plan ve takip':['Plan and tracking','Plan y seguimiento','Plan et suivi'],
'Haftalık görevler':['Weekly tasks','Tareas semanales','Tâches de la semaine'],
'Günlük plan ve ilerleme':['Daily plan and progress','Plan diario y progreso','Plan quotidien et progrès'],
'Puan takibi':['Score tracking','Seguimiento de puntuación','Suivi des scores'],
'Band gidişini izle':['Follow your band trend','Sigue tu evolución de band','Suis l’évolution de ton band'],
'Hata defteri':['Error notebook','Cuaderno de errores','Carnet d’erreurs'],
'Yanlışlarını not et':['Log your mistakes','Anota tus errores','Note tes erreurs'],
'Geçmiş denemeler':['Past attempts','Intentos anteriores','Essais précédents'],
'Skorlar ve bandlar':['Scores and bands','Puntuaciones y bands','Scores et bands'],
'Claude’dan geri bildirim':['Feedback from Claude','Comentarios de Claude','Retour de Claude'],
'Writing ve Speaking için band tahmini':['Band estimate for Writing and Speaking','Band estimado para Writing y Speaking','Estimation de band pour Writing et Speaking'],
'Sınav bilgisi':['Exam information','Información del examen','Infos sur l’examen'],
'IELTS rehberi':['IELTS guide','Guía IELTS','Guide IELTS'],
'Listening, Reading, Speaking, Writing kuralları ve stratejiler':['Rules and strategies for Listening, Reading, Speaking, Writing','Reglas y estrategias de Listening, Reading, Speaking, Writing','Règles et stratégies pour Listening, Reading, Speaking, Writing'],
'IELTS taktikleri':['IELTS tactics','Tácticas IELTS','Astuces IELTS'],
'Soru tipine göre kısa ipuçları':['Short tips by question type','Consejos breves por tipo de pregunta','Conseils courts par type de question'],
'IELTS sınav kuralları':['IELTS exam rules','Reglas del examen IELTS','Règles de l’examen IELTS'],
'Format, yasaklar, kontrol listesi':['Format, prohibitions, checklist','Formato, prohibiciones, lista de control','Format, interdits, liste de contrôle'],
'Duolingo English Test':['Duolingo English Test','Duolingo English Test','Duolingo English Test'],
'Kurallar ve gereksinimler':['Rules and requirements','Reglas y requisitos','Règles et exigences'],
'Kişisel planın hesabınla gelir':['Your personal plan comes with your account','Tu plan personal viene con tu cuenta','Ton plan personnel arrive avec ton compte'],
'Hesap açınca haftalık görevlerin, puan takibin ve hata defterin burada görünür.':['Once you sign up, your weekly tasks, score tracking and error notebook appear here.','Al crear tu cuenta, aquí aparecerán tus tareas semanales, el seguimiento de puntuación y tu cuaderno de errores.','Une fois ton compte créé, tes tâches de la semaine, ton suivi des scores et ton carnet d’erreurs apparaissent ici.'],
'Plan hesap açanlara özel':['The plan is for account holders','El plan es para quienes tienen cuenta','Le plan est réservé aux comptes'],
'Haftalık görevlerin, puan takibin ve hata defterin hesabına bağlı tutulur. Hesabını aç, her cihazdan kaldığın yerden devam et.':['Your weekly tasks, score tracking and error notebook are tied to your account. Sign up and continue from any device.','Tus tareas semanales, el seguimiento y el cuaderno de errores están ligados a tu cuenta. Crea una y continúa desde cualquier dispositivo.','Tes tâches, ton suivi et ton carnet d’erreurs sont liés à ton compte. Crée-le et reprends depuis n’importe quel appareil.'],
'Telefonuna uygulama gibi kur':['Install it on your phone like an app','Instálala en tu teléfono como una app','Installe-la sur ton téléphone comme une appli'],
'Mağazadan indirmen gerekmez. iPhone: Safari’de Paylaş düğmesi, sonra “Ana Ekrana Ekle”. Android: Chrome menüsünden “Uygulamayı yükle”. Aynı hesapla her yerden devam edersin.':['No store download needed. iPhone: Share button in Safari, then “Add to Home Screen”. Android: “Install app” in the Chrome menu. Use the same account anywhere.','No hace falta descargar nada. iPhone: botón Compartir en Safari y “Añadir a pantalla de inicio”. Android: “Instalar aplicación” en el menú de Chrome. Usa la misma cuenta en todas partes.','Aucun téléchargement en magasin. iPhone : bouton Partager dans Safari puis « Sur l’écran d’accueil ». Android : « Installer l’application » dans le menu Chrome. Même compte partout.'],
'Uygulamayı yükle':['Install the app','Instalar la app','Installer l’appli'],
'IELTS Planet bağımsız, ücretsiz bir pratik platformudur. IELTS; British Council, IDP: IELTS Australia ve Cambridge University Press & Assessment\'ın ortak sahip olduğu bir markadır. Bu site onlarla bağlantılı değildir ve onlar tarafından onaylanmamıştır. Tüm sorular özgün olarak üretilmiştir.':['IELTS Planet is an independent, free practice platform. IELTS is a trademark jointly owned by the British Council, IDP: IELTS Australia and Cambridge University Press & Assessment. This site is not affiliated with or endorsed by them. All questions are original.','IELTS Planet es una plataforma de práctica independiente y gratuita. IELTS es una marca propiedad conjunta del British Council, IDP: IELTS Australia y Cambridge University Press & Assessment. Este sitio no está afiliado ni respaldado por ellos. Todas las preguntas son originales.','IELTS Planet est une plateforme d’entraînement indépendante et gratuite. IELTS est une marque détenue conjointement par le British Council, IDP: IELTS Australia et Cambridge University Press & Assessment. Ce site n’est pas affilié à eux ni approuvé par eux. Toutes les questions sont originales.'],
'Kurumsal kimlik':['Brand identity','Identidad de marca','Identité visuelle'],
'Sınav kuralları':['Exam rules','Reglas del examen','Règles de l’examen'],
'Kullanıcı adı veya e-posta':['Username or email','Usuario o correo electrónico','Nom d’utilisateur ou e-mail'],
'Şifre':['Password','Contraseña','Mot de passe'],
'Şifremi veya e-postamı unuttum':['I forgot my password or email','Olvidé mi contraseña o correo','J’ai oublié mon mot de passe ou e-mail'],
'Hesap açmadan da deneyebilirsin. O zaman ilerlemen yalnızca bu tarayıcıda kalır.':['You can also try without an account. Your progress then stays only in this browser.','También puedes probar sin cuenta. Tu progreso se quedará solo en este navegador.','Tu peux aussi essayer sans compte. Ta progression reste alors dans ce navigateur uniquement.'],
'Misafir olarak devam et':['Continue as guest','Continuar como invitado','Continuer en invité'],
'E-posta yazmak zorunda değilsin. Kullanıcı adı 3-24 karakter, harf, rakam, nokta, tire veya alt çizgi olabilir. E-posta olmadan açılan hesapta şifreni unutursan yenileyemezsin, o yüzden şifreni not et.':['You don’t have to enter an email. A username has 3–24 characters: letters, digits, dot, hyphen or underscore. Without an email you can’t reset a forgotten password, so keep your password safe.','No es obligatorio poner correo. El usuario tiene 3–24 caracteres: letras, números, punto, guion o guion bajo. Sin correo no podrás restablecer la contraseña, así que guárdala bien.','L’e-mail n’est pas obligatoire. Le nom d’utilisateur compte 3 à 24 caractères : lettres, chiffres, point, tiret ou tiret bas. Sans e-mail, impossible de réinitialiser un mot de passe oublié, garde-le bien.'],
'Kelime atölyesi':['Vocabulary workshop','Taller de vocabulario','Atelier de vocabulaire'],
'Hızlı quiz':['Quick quiz','Quiz rápido','Quiz rapide'],
'Başla':['Start','Empezar','Commencer'],
'Geri bildirim al':['Get feedback','Recibir comentarios','Obtenir un retour'],
'Henüz kayıtlı deneme yok.':['No attempts recorded yet.','Aún no hay intentos guardados.','Aucun essai enregistré pour l’instant.'],
'Bir alıştırma yap':['Do a practice','Haz una práctica','Fais un exercice'],
'Yükleniyor…':['Loading…','Cargando…','Chargement…'],
'Listeyi aç':['Open the list','Abrir la lista','Ouvrir la liste'],
'Mini sorulara git':['Go to mini questions','Ir a las mini preguntas','Aller aux mini questions'],
'Misafir: ilerleme bu tarayıcıda kalır':['Guest: progress stays in this browser','Invitado: el progreso se queda en este navegador','Invité : la progression reste dans ce navigateur'],
'Hesabım':['My account','Mi cuenta','Mon compte'],
'Çıkış yap':['Log out','Cerrar sesión','Se déconnecter'],
'Taktikler':['Tactics','Tácticas','Astuces'],
'IELTS’e ücretsiz hazırlan':['Prepare for IELTS for free','Prepárate gratis para el IELTS','Prépare l’IELTS gratuitement']
};
var NOTE=['This page is available in Turkish only for now. The menu, home and sign-in pages are translated.','Esta página está por ahora solo en turco. El menú, el inicio y el acceso están traducidos.','Cette page n’est pour l’instant disponible qu’en turc. Le menu, l’accueil et la connexion sont traduits.'];
var FULL=['','auth','practice'];
var IDX={en:0,es:1,fr:2};
function cur(){var l=null;try{l=localStorage.getItem('ip:lang')}catch(e){}return l&&(l in IDX||l==='tr')?l:'tr'}
var lang=cur(),busy=false;
function tr(s){if(lang==='tr')return s;var e=D[s];return e&&e[IDX[lang]]||s}
window.IPT=tr;
function walk(root){
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),n,L=[];
  while((n=w.nextNode())){var p=n.parentNode&&n.parentNode.tagName;if(p==='SCRIPT'||p==='STYLE'||p==='SELECT'||p==='OPTION')continue;L.push(n)}
  L.forEach(function(n){
    var v=n.nodeValue,t=v.trim();if(!t)return;
    var o=n.__ipo;
    if(o===undefined||(n.__ipt!==v&&D[t])){o=t;n.__ipo=t}
    if(n.__ipo!==undefined&&!D[n.__ipo]&&!D[t]){return}
    var base=D[t]?t:n.__ipo;if(!D[base])return;
    var out=tr(base);n.__ipo=base;
    var nv=v.replace(t,out);if(nv!==v){n.nodeValue=nv}n.__ipt=n.nodeValue;
  });
  var at=root.querySelectorAll?root.querySelectorAll('[aria-label],[placeholder],[title]'):[];
  at.forEach(function(el){['aria-label','placeholder','title'].forEach(function(a){var v=el.getAttribute(a);if(!v)return;var k='__ip_'+a;if(el[k]===undefined||(D[v]&&el[k]!==v))el[k]=v;if(D[el[k]]){var nv=tr(el[k]);if(nv!==v)el.setAttribute(a,nv)}})});
}
function note(){
  var r=(location.hash.replace(/^#\/?/,'')||'').split('/')[0],app=document.getElementById('app'),el=document.getElementById('langnote');
  var need=lang!=='tr'&&app&&r!=='test'&&FULL.indexOf(r)<0;
  if(!need){if(el)el.remove();return}
  var t=NOTE[IDX[lang]];
  if(!el){el=document.createElement('div');el.id='langnote';el.style.cssText='background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:10px;padding:8px 12px;margin:0 0 14px;font-size:13px';el.setAttribute('data-ipskip','1')}
  if(el.textContent!==t)el.textContent=t;
  if(el.parentNode!==app||app.firstChild!==el)app.insertBefore(el,app.firstChild);
}
function run(){if(busy)return;busy=true;try{walk(document.body);note()}finally{busy=false}}
var pend=false;
function sched(){if(pend)return;pend=true;requestAnimationFrame(function(){pend=false;run()})}
function mount(){
  document.documentElement.lang=lang;
  var top=document.getElementById('top');
  if(top&&!document.getElementById('langsel')){
    var s=document.createElement('select');s.id='langsel';s.setAttribute('aria-label','Language');
    s.style.cssText='margin-left:auto;margin-right:10px;border:1px solid #d7dde8;border-radius:999px;padding:6px 10px;background:#fff;font:inherit;font-size:13px;font-weight:600;color:#1f3a63;cursor:pointer;max-width:110px';
    LANGS.forEach(function(l){var o=document.createElement('option');o.value=l[0];o.textContent=l[1];if(l[0]===lang)o.selected=true;s.appendChild(o)});
    s.onchange=function(){lang=s.value;try{localStorage.setItem('ip:lang',lang)}catch(e){}document.documentElement.lang=lang;if(window.IP_ROUTE)window.IP_ROUTE();run()};
    var acct=document.getElementById('acct');top.insertBefore(s,acct||null);
  }
  run();
  new MutationObserver(sched).observe(document.body,{childList:true,subtree:true,characterData:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
