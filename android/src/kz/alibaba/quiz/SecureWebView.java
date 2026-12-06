/* © 2026 azaa29457-dot. Приложение Alibaba для Android. */
package kz.alibaba.quiz;

import android.content.Context;
import android.view.ViewStructure;
import android.webkit.WebView;

/**
 * WebView, который не отдаёт текст страницы системе: ни помощникам (Gemini «что на экране»),
 * ни автозаполнению, ни «захвату контента». Вместе с FLAG_SECURE ИИ не видит ни картинку, ни текст.
 */
public class SecureWebView extends WebView {
    public SecureWebView(Context c) { super(c); }

    @Override public void onProvideVirtualStructure(ViewStructure s) { }
    @Override public void onProvideAutofillVirtualStructure(ViewStructure s, int flags) { }
    @Override public void onProvideContentCaptureStructure(ViewStructure s, int flags) { }
    @Override public void onProvideStructure(ViewStructure s) { }
    @Override public void onProvideAutofillStructure(ViewStructure s, int flags) { }
}
