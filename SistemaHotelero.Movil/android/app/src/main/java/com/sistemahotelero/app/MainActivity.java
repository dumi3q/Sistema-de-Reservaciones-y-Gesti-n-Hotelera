package com.sistemahotelero.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

/** Registra el almacenamiento seguro local antes de iniciar la interfaz de Capacitor. */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HotelSessionStoragePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
