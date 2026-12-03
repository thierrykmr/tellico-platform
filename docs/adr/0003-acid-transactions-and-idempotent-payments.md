# ADR-0003 : Transactions ACID, decrementation atomique de stock et paiements idempotents

- **Statut** : Accepted
- **Date** : 2026-12-02
- **Phase** : Phase 1 — Fiabilite metier

## Contexte
L'audit initial de `tellico-back` a revele trois risques critiques sur le flux commande/paiement :
1. **Race condition (sur-vente)** : `CartService.orderCart` lisait `item.product.quantity`, verifiait en memoire puis faisait un `update` classique. Deux requetes concurrentes pouvaient acheter le dernier article en stock.
2. **Double decrementation du stock** : `orderCart` decrementait le stock, puis `processPayment` le decrementait une seconde fois.
3. **Absence d'idempotence paiement** : un retry reseau ou un double clic client pouvait declencher deux debits et deux factures.

## Decision
1. **Transactions ACID + Mise a jour conditionnelle atomique** dans `tellico-back/src/module/cart/service/cart.service.ts` :
   - `orderCart` s'execute dans `this.dataSource.transaction(...)`.
   - Chaque ligne de stock est decrementee via `UPDATE products SET quantity = quantity - :qty WHERE id = :id AND quantity >= :qty`. Si `affected === 0`, la transaction rollback integralement avec une `BadRequestException`.
   - `processPayment` ne decremente plus jamais le stock (deja reserve atomiquement a la commande).
2. **Module `payment` decouple** (`tellico-back/src/module/payment/`) :
   - **Idempotence** : cle unique `idempotency_key` indexee en base (`PaymentEntity`). Un appel repete avec la meme cle par le meme utilisateur retourne le paiement existant sans rappeler le prestataire.
   - **Inversion de dependance (SOLID - DIP)** : le service depend de l'interface `PaymentGateway` (`PAYMENT_GATEWAY` token), injectee avec `MockPaymentGateway` en dev/test et remplacable par Stripe/Adyen sans modifier la logique metier.
   - **Machine a etats explicite** : `PENDING -> AUTHORIZED -> CAPTURED / FAILED / REFUNDED`.
   - **Emission d'evenement conforme au contrat** : `payment.completed.v1` avec `amountCents` entier.

## Alternatives ecartees
- **Verrou pessimiste `SELECT ... FOR UPDATE` partout** : fonctionne aussi, mais la mise a jour conditionnelle atomique (`WHERE quantity >= ?`) est plus legere en contention de verrous et suffisante ici.
- **Integrer directement le SDK Stripe dans `CartService`** : viole le principe de responsabilite unique (SRP) et rend les tests unitaires couples au fournisseur externe.

## Consequences
- **Positives** :
  - Integrite financiere et stock garantie meme sous concurrence.
  - Tests unitaires rapides et deterministes (mock du `PaymentGateway` et de `DataSource.transaction`).
  - Extraction future en microservice `payment` facilitee.
- **Negatives / Trade-offs** :
  - Si un panier passe `ORDERED` mais n'est jamais paye, il faudra prevoir un mecanisme d'expiration (job periodique ou event TTL) pour liberer le stock reserve.
