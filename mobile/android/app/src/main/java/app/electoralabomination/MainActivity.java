package app.electoralabomination;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // the app's own plugin: updates from GitHub releases
        registerPlugin(UpdaterPlugin.class);
        // "Save as" for scenario files
        registerPlugin(SaveFilePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
