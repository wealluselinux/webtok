package com.webtok.app;

import android.view.View;

interface Screen {
    View view();
    void onShow();
    void onHide();
    /** return true if the screen consumed the back press */
    boolean onBack();
}
