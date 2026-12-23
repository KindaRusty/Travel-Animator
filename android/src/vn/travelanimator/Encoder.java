package vn.travelanimator;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.util.Base64;
import java.io.IOException;
import java.nio.ByteBuffer;

/**
 * H.264 encoder for phones whose WebView cannot encode video itself. Takes JPEG frames and answers with the
 * encoded data as text: one line per piece, "c" (configuration), "k" (key frame) or "p", then base64.
 */
final class Encoder {
    private final int width, height, fps;
    private final MediaCodec codec;
    private final int[] rgb;
    private final byte[] luma;
    private Bitmap reused;
    private long frame;

    Encoder(int width, int height, int fps, int bitrate) throws IOException {
        this.width = width;
        this.height = height;
        this.fps = fps;
        rgb = new int[width * height];
        luma = new byte[width];
        MediaCodec c = null;
        // High profile looks better at the same size; not every encoder accepts being asked for it.
        for (boolean high : new boolean[] {true, false}) {
            c = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
            MediaFormat f = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height);
            f.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
            f.setInteger(MediaFormat.KEY_BIT_RATE, bitrate);
            f.setInteger(MediaFormat.KEY_FRAME_RATE, fps);
            f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2);
            f.setInteger(MediaFormat.KEY_COLOR_STANDARD, MediaFormat.COLOR_STANDARD_BT709);
            f.setInteger(MediaFormat.KEY_COLOR_RANGE, MediaFormat.COLOR_RANGE_LIMITED);
            f.setInteger(MediaFormat.KEY_COLOR_TRANSFER, MediaFormat.COLOR_TRANSFER_SDR_VIDEO);
            if (high) {
                f.setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileHigh);
                f.setInteger(MediaFormat.KEY_LEVEL, MediaCodecInfo.CodecProfileLevel.AVCLevel4);
            }
            try {
                c.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
                c.start();
                break;
            } catch (RuntimeException e) {
                c.release();
                if (!high) throw e;
            }
        }
        codec = c;
    }

    String add(String jpeg) {
        byte[] data = Base64.decode(jpeg, Base64.DEFAULT);
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inMutable = true;
        o.inBitmap = reused;
        reused = BitmapFactory.decodeByteArray(data, 0, data.length, o);
        reused.getPixels(rgb, 0, width, 0, 0, width, height);
        StringBuilder out = new StringBuilder();
        int i;
        while ((i = codec.dequeueInputBuffer(10000)) < 0) drain(out, false);
        fill(codec.getInputImage(i));
        codec.queueInputBuffer(i, 0, width * height * 3 / 2, frame++ * 1000000 / fps, 0);
        drain(out, false);
        return out.toString();
    }

    String finish() {
        StringBuilder out = new StringBuilder();
        int i;
        while ((i = codec.dequeueInputBuffer(10000)) < 0) drain(out, false);
        codec.queueInputBuffer(i, 0, 0, frame * 1000000 / fps, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
        drain(out, true);
        close();
        return out.toString();
    }

    void close() {
        try {
            codec.stop();
        } catch (IllegalStateException ignored) {
            // Already stopped by an error.
        }
        codec.release();
    }

    /** RGB to BT.709 video levels, 4:2:0. */
    private void fill(Image im) {
        Image.Plane[] p = im.getPlanes();
        ByteBuffer y = p[0].getBuffer(), u = p[1].getBuffer(), v = p[2].getBuffer();
        final int yRow = p[0].getRowStride(), cRow = p[1].getRowStride(), step = p[1].getPixelStride();
        for (int r = 0; r < height; r++) {
            for (int c = 0, k = r * width; c < width; c++, k++) {
                int q = rgb[k];
                luma[c] = (byte) ((11966 * (q >> 16 & 255) + 40254 * (q >> 8 & 255) + 4064 * (q & 255) + 1081344) >> 16);
            }
            y.position(r * yRow);
            y.put(luma, 0, width);
        }
        for (int r = 0; r < height / 2; r++)
            for (int c = 0, k = r * 2 * width, at = r * cRow; c < width / 2; c++, k += 2, at += step) {
                int a = rgb[k], b = rgb[k + 1], d = rgb[k + width], e = rgb[k + width + 1];
                int red = (a >> 16 & 255) + (b >> 16 & 255) + (d >> 16 & 255) + (e >> 16 & 255);
                int green = (a >> 8 & 255) + (b >> 8 & 255) + (d >> 8 & 255) + (e >> 8 & 255);
                int blue = (a & 255) + (b & 255) + (d & 255) + (e & 255);
                u.put(at, (byte) ((-6596 * red - 22189 * green + 28784 * blue + 33685504) >> 18));
                v.put(at, (byte) ((28784 * red - 26145 * green - 2639 * blue + 33685504) >> 18));
            }
    }

    private void drain(StringBuilder out, boolean toEnd) {
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        while (true) {
            int i = codec.dequeueOutputBuffer(info, toEnd ? 10000 : 0);
            if (i == MediaCodec.INFO_TRY_AGAIN_LATER) {
                if (toEnd) continue;
                return;
            }
            if (i < 0) continue;
            if (info.size > 0) {
                byte[] data = new byte[info.size];
                ByteBuffer b = codec.getOutputBuffer(i);
                b.position(info.offset);
                b.get(data);
                char kind = (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0 ? 'c'
                    : (info.flags & MediaCodec.BUFFER_FLAG_KEY_FRAME) != 0 ? 'k' : 'p';
                out.append(kind).append(Base64.encodeToString(data, Base64.NO_WRAP)).append('\n');
            }
            codec.releaseOutputBuffer(i, false);
            if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
        }
    }
}
