package com.sistemahotelero.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Conserva la sesión cifrada con AES-GCM y una clave no exportable de Android Keystore. */
@CapacitorPlugin(name = "HotelSessionStorage")
public class HotelSessionStoragePlugin extends Plugin {
    private static final String KEY_ALIAS = "HotelHub.Session.v1";

    /** Obtiene el archivo privado que solo contiene el texto cifrado y su IV. */
    private SharedPreferences storage() {
        return getContext().getSharedPreferences("hotelhub_secure_session", Context.MODE_PRIVATE);
    }

    /** Crea o recupera una clave del sistema; la clave nunca cruza al código JavaScript. */
    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY_ALIAS)) {
            return (SecretKey) store.getKey(KEY_ALIAS, null);
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return generator.generateKey();
    }

    /** Cifra la sesión completa con un IV nuevo y autenticación GCM en cada guardado. */
    @PluginMethod
    public void guardar(PluginCall call) {
        String value = call.getString("value");
        if (value == null || value.length() > 50000) {
            call.reject("La sesión no tiene un formato válido.");
            return;
        }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            storage().edit()
                    .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                    .putString("data", Base64.encodeToString(
                            cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP))
                    .apply();
            call.resolve();
        } catch (Exception error) {
            call.reject("No se pudo proteger la sesión en este dispositivo.");
        }
    }

    /** Descifra con la clave del dispositivo y descarta copias que no puedan autenticarse. */
    @PluginMethod
    public void leer(PluginCall call) {
        String data = storage().getString("data", null);
        String iv = storage().getString("iv", null);
        JSObject response = new JSObject();
        if (data == null || iv == null) {
            response.put("value", JSObject.NULL);
            call.resolve(response);
            return;
        }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(),
                    new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            response.put("value", new String(
                    cipher.doFinal(Base64.decode(data, Base64.NO_WRAP)), StandardCharsets.UTF_8));
            call.resolve(response);
        } catch (Exception error) {
            storage().edit().clear().apply();
            call.reject("La sesión guardada ya no está disponible.");
        }
    }

    /** Retira el contenido cifrado al cerrar la sesión del usuario. */
    @PluginMethod
    public void eliminar(PluginCall call) {
        storage().edit().clear().apply();
        call.resolve();
    }
}
