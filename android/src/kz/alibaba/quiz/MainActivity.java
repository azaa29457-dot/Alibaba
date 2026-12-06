/* © 2026 azaa29457-dot. Приложение Alibaba для Android. */
package kz.alibaba.quiz;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.media.AudioRecordingConfiguration;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.webkit.JavascriptInterface;
import android.widget.FrameLayout;
import java.util.List;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Сайт игры в защищённом окне.
 * FLAG_SECURE: скриншоты, запись и демонстрация экрана (в том числе Gemini Live, «Обвести и найти»,
 * другие ИИ-помощники) получают чёрный экран. Текст страницы не отдаётся помощникам и автозаполнению (SecureWebView).
 * Сайт узнаёт приложение по строке «AlibabaApp/…» в User-Agent и сообщает ему о потере фокуса/экрана для античита.
 */
public class MainActivity extends Activity {
    static final String HOME = "https://azaa29457-dot.github.io/Alibaba/";
    static final String HOST = "azaa29457-dot.github.io";
    static final int REQ_MIC = 1, REQ_FILE = 2;

    private SecureWebView web;
    private PermissionRequest pendingPerm;
    private ValueCallback<Uri[]> fileCb;
    private boolean offline;
    private AudioManager am;
    private AudioManager.AudioRecordingCallback recCb;
    private volatile boolean inGame, focusLost;
    private AudioManager.AudioPlaybackCallback playCb;
    private AudioFocusRequest focusReq;
    private final Handler main = new Handler(Looper.getMainLooper());

    /* Звук: во время игры приложение держит «аудиофокус». Если его забирает другое приложение
       (Gemini начал говорить, звонок, музыка) или где-то играет голос ассистента — сайт узнаёт сразу. */
    private final AudioManager.OnAudioFocusChangeListener focusL = new AudioManager.OnAudioFocusChangeListener() {
        @Override public void onAudioFocusChange(int f) {
            if (f == AudioManager.AUDIOFOCUS_GAIN) focusLost = false;
            else if (f == AudioManager.AUDIOFOCUS_LOSS || f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) focusLost = true;
            sendAud(); // LOSS_TRANSIENT_CAN_DUCK (уведомление) — нарушение, только если играет голос ассистента
        }
    };

    private boolean assistantPlaying() {
        if (Build.VERSION.SDK_INT < 26) return false;
        try {
            for (AudioPlaybackConfiguration c : am.getActivePlaybackConfigurations())
                if (c.getAudioAttributes().getUsage() == AudioAttributes.USAGE_ASSISTANT) return true;
        } catch (Throwable t) { }
        return false;
    }
    private String aud() { return focusLost + "," + assistantPlaying(); }
    private void sendAud() { if (inGame) tell("aud(" + aud() + ")"); }

    private void grab(boolean on) {
        try {
            int r;
            if (Build.VERSION.SDK_INT >= 26) {
                if (focusReq == null) focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setWillPauseWhenDucked(true).setOnAudioFocusChangeListener(focusL, main).build();
                if (!on) { am.abandonAudioFocusRequest(focusReq); return; }
                r = am.requestAudioFocus(focusReq);
            } else {
                if (!on) { am.abandonAudioFocus(focusL); return; }
                r = am.requestAudioFocus(focusL, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
            focusLost = r != AudioManager.AUDIOFOCUS_REQUEST_GRANTED; // не дали (идёт звонок и т. п.) — тоже нарушение
        } catch (Throwable t) { }
    }

    /* Мост для сайта: версия приложения, режим игры (весь экран), сколько записей с микрофона идёт на телефоне */
    public class Bridge {
        @JavascriptInterface public String ver() { return "3"; }
        @JavascriptInterface public int rec() { return recCount(); }
        @JavascriptInterface public String aud() { return MainActivity.this.aud(); }
        @JavascriptInterface public void game(final boolean on) { runOnUiThread(new Runnable() { public void run() { immersive(on); } }); }
    }

    /* Все записи с микрофона на телефоне (без фонового «Окей, Google»): если записывает кто-то кроме игры — это голосовой ИИ */
    private int recCount() {
        try {
            int n = 0;
            for (AudioRecordingConfiguration c : am.getActiveRecordingConfigurations()) if (c.getClientAudioSource() != 1999) n++;
            return n;
        } catch (Throwable t) { return -1; }
    }

    @SuppressWarnings("deprecation")
    private void immersive(boolean on) {
        if (on != inGame) { if (on) grab(true); else { grab(false); focusLost = false; } }
        inGame = on;
        View d = getWindow().getDecorView();
        d.setSystemUiVisibility(on ? (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE) : 0);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // защита экрана: ничего не попадает в скриншоты, запись, демонстрацию экрана и ИИ-помощников
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);
        // плавающие окна других приложений (ИИ-«пузыри», переводчики поверх экрана) скрыты, пока открыта игра
        if (Build.VERSION.SDK_INT >= 31) getWindow().setHideOverlayWindows(true);
        am = (AudioManager) getSystemService(AUDIO_SERVICE);
        try {
            recCb = new AudioManager.AudioRecordingCallback() {
                @Override public void onRecordingConfigChanged(List<AudioRecordingConfiguration> c) { tell("rec(" + recCount() + ")"); }
            };
            am.registerAudioRecordingCallback(recCb, new Handler(Looper.getMainLooper()));
        } catch (Throwable t) { recCb = null; }
        if (Build.VERSION.SDK_INT >= 26) try {
            playCb = new AudioManager.AudioPlaybackCallback() {
                @Override public void onPlaybackConfigChanged(List<AudioPlaybackConfiguration> c) { sendAud(); }
            };
            am.registerAudioPlaybackCallback(playCb, main);
        } catch (Throwable t) { playCb = null; }

        web = new SecureWebView(this);
        if (Build.VERSION.SDK_INT >= 30) web.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS);
        if (Build.VERSION.SDK_INT >= 26) web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) { return true; } // не выделять и не копировать текст вопроса
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " AlibabaApp/1");
        CookieManager.getInstance().setAcceptCookie(true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/Alibaba")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { }
                return true; // чужие сайты — в браузере, не в защищённом окне
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    offline = true;
                    view.loadDataWithBaseURL(null, OFFLINE, "text/html", "utf-8", null);
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        for (String res : r.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                    r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                                } else {
                                    if (pendingPerm != null) pendingPerm.deny();
                                    pendingPerm = r;
                                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                                }
                                return;
                            }
                        }
                        r.deny();
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try { startActivityForResult(params.createIntent(), REQ_FILE); }
                catch (ActivityNotFoundException e) { fileCb.onReceiveValue(null); fileCb = null; return false; }
                return true;
            }
        });

        web.addJavascriptInterface(new Bridge(), "AlibabaNative");
        // обёртка не пропускает события специальных возможностей от страницы
        FrameLayout box = new FrameLayout(this) {
            @Override public boolean requestSendAccessibilityEvent(View child, AccessibilityEvent e) { return false; }
            @Override public boolean onRequestSendAccessibilityEvent(View child, AccessibilityEvent e) { return false; }
        };
        box.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        box.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(box);
        if (saved != null) web.restoreState(saved);
        else loadFresh(startUrl(getIntent()));
    }

    /* Страница игры всегда свежая (не из кэша): у организатора и игрока одна версия */
    private void loadFresh(String url) {
        java.util.Map<String, String> h = new java.util.HashMap<>();
        h.put("Cache-Control", "no-cache"); h.put("Pragma", "no-cache");
        web.loadUrl(url, h);
    }

    private String startUrl(Intent it) {
        Uri d = it != null ? it.getData() : null;
        if (d != null && HOST.equals(d.getHost()) && d.getPath() != null && d.getPath().startsWith("/Alibaba")) return d.toString();
        return HOME;
    }

    @Override
    protected void onNewIntent(Intent it) {
        super.onNewIntent(it);
        if (it != null && it.getData() != null) loadFresh(startUrl(it));
    }

    /* Античит: сообщаем странице, что окно потеряло фокус (поверх что-то открыто) или ушло с экрана */
    private void tell(String js) { if (web != null && !offline) web.evaluateJavascript("window.AlibabaApp&&AlibabaApp." + js, null); }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has && inGame) grab(true); // вернулись в игру — забираем звук обратно (голос ИИ замолкает)
        tell("focus(" + has + ")");
        sendAud();
    }

    @Override
    protected void onPause() {
        tell("visible(false)");
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        tell("visible(true)"); tell("rec(" + recCount() + ")"); if (inGame) immersive(true);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == REQ_MIC && pendingPerm != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) pendingPerm.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pendingPerm.deny();
            pendingPerm = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCb = null;
            return;
        }
        super.onActivityResult(code, result, data);
    }

    @Override
    public void onBackPressed() {
        if (offline) { offline = false; loadFresh(HOME); return; }
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (recCb != null) try { am.unregisterAudioRecordingCallback(recCb); } catch (Throwable t) { }
        if (Build.VERSION.SDK_INT >= 26 && playCb != null) try { am.unregisterAudioPlaybackCallback(playCb); } catch (Throwable t) { }
        grab(false);
        if (web != null) { web.stopLoading(); web.destroy(); }
        super.onDestroy();
    }

    static final String OFFLINE = "<!DOCTYPE html><html lang=ru><meta name=viewport content='width=device-width,initial-scale=1'>"
        + "<body style='margin:0;display:grid;place-items:center;min-height:100vh;background:#2A1A7A;color:#fff;font:18px system-ui,sans-serif;text-align:center'>"
        + "<div style='padding:24px'><div style='font-size:56px'>📡</div><h2>Нет интернета</h2><p>Включи интернет и нажми кнопку.</p>"
        + "<button onclick=\"location.href='" + HOME + "'\" style='font:inherit;font-weight:700;padding:14px 26px;border:0;border-radius:14px;background:#FFD23F;color:#222'>Повторить</button></div>";
}
