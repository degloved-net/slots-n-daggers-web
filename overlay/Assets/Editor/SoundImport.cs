using System.IO;
using UnityEditor;
using UnityEngine;

public class SoundImport : AssetPostprocessor
{
	private void OnPreprocessAudio()
	{
		AudioImporter importer = (AudioImporter)assetImporter;
		byte[] header = new byte[44];
		using (FileStream file = File.OpenRead(assetPath))
		{
			file.Read(header, 0, header.Length);
		}
		float seconds = (float)System.BitConverter.ToInt32(header, 40) / System.BitConverter.ToInt32(header, 28);
		AudioImporterSampleSettings settings = importer.defaultSampleSettings;
		settings.loadType = seconds > 15f ? AudioClipLoadType.CompressedInMemory : AudioClipLoadType.DecompressOnLoad;
		settings.compressionFormat = AudioCompressionFormat.AAC;
		settings.quality = 0.4f;
		importer.defaultSampleSettings = settings;
	}
}
