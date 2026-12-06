/* © 2026 azaa29457-dot. Приложение Alibaba для Android. */
package kz.alibaba.quiz;

import android.content.Context;
import android.view.View;
import android.view.ViewStructure;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeProvider;
import android.webkit.WebView;

/**
 * WebView, который не отдаёт текст страницы системе: ни помощникам (Gemini «что на экране»),
 * ни автозаполнению, ни «захвату контента». Вместе с FLAG_SECURE ИИ не видит ни картинку, ни текст.
 */
public class SecureWebView extends WebView {
    public SecureWebView(Context c) { super(c); setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS); }

    /* Службы специальных возможностей (через них ИИ-приложения читают чужой экран) не получают ни дерева страницы, ни событий с текстом */
    @Override public AccessibilityNodeProvider getAccessibilityNodeProvider() { return null; }
    @Override public boolean dispatchPopulateAccessibilityEvent(AccessibilityEvent e) { return true; }
    @Override public void onPopulateAccessibilityEvent(AccessibilityEvent e) { }
    @Override public void sendAccessibilityEvent(int type) { }
    @Override public void sendAccessibilityEventUnchecked(AccessibilityEvent e) { }
    @Override public boolean requestSendAccessibilityEvent(View child, AccessibilityEvent e) { return false; }

    @Override public void onProvideVirtualStructure(ViewStructure s) { }
    @Override public void onProvideAutofillVirtualStructure(ViewStructure s, int flags) { }
    @Override public void onProvideContentCaptureStructure(ViewStructure s, int flags) { }
    @Override public void onProvideStructure(ViewStructure s) { }
    @Override public void onProvideAutofillStructure(ViewStructure s, int flags) { }
}
