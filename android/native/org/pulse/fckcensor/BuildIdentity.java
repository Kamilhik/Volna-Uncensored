package org.pulse.fckcensor;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import java.security.MessageDigest;
/** Permits only this locally signed copy in Passport's local startup self-check. */
public final class BuildIdentity {
    public static boolean matches(Context context) {
        try {
            if(!"ru.yandex.music".equals(context.getPackageName()))return false;
            PackageInfo info=context.getPackageManager().getPackageInfo(context.getPackageName(),PackageManager.GET_SIGNATURES);
            if(info.signatures==null||info.signatures.length!=1)return false;
            byte[] digest=MessageDigest.getInstance("SHA-256").digest(info.signatures[0].toByteArray());
            StringBuilder hex=new StringBuilder();for(byte value:digest)hex.append(String.format(java.util.Locale.ROOT,"%02x",value&255));
            return "c123fdb4ca9e6ee629205b824ae04083531fc274d7e219b7954b86cc8be0b6bf".equals(hex.toString());
        }catch(Exception error){return false;}
    }
}
