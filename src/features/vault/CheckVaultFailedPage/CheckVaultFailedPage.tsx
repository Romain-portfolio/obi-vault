import AppButton from '../../../components/ui/Buttons/AppButton/AppButton';

import styles from './CheckVaultFailedPage.module.css';

export default function CheckVaultFailedPage() {
    return (
        <div className={styles.checkVaultFailedPage}>
            <h1>Coffre inaccessible</h1>
            <p>Impossible d'accéder au dossier du coffre.</p>
            <p>Vérifiez que l'application a accès à son dossier de données, puis réessayez.</p>
            <AppButton
                onClick={() => {
                    window.location.reload();
                }}
            >
                Réessayer
            </AppButton>
        </div>
    );
}
